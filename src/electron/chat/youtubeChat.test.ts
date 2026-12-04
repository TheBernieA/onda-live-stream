import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import type { ChatEvent } from '../ipcContract';
import { ChatHub, type AccountsLike } from './chatHub';
import type { ProviderDeps } from './provider';
import { MIN_POLL_MS, OFFLINE_CHECK_MS, readItems, YouTubeChat } from './youtubeChat';

const quiet: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  child: () => quiet,
};

/** A hand-driven clock: steps run when the test says so. */
function clock() {
  let queue: { fn: () => void; ms: number }[] = [];
  return {
    schedule: (fn: () => void, ms: number) => {
      const entry = { fn, ms };
      queue.push(entry);
      return () => (queue = queue.filter((e) => e !== entry));
    },
    /** Run the next pending step (and let its awaits finish); returns its delay. */
    async tick(): Promise<number | undefined> {
      const next = queue.shift();
      next?.fn();
      await new Promise((r) => setTimeout(r, 0));
      return next?.ms;
    },
    get pending() {
      return queue.length;
    },
  };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const apiError = (status: number, reason: string): Response =>
  json({ error: { code: status, errors: [{ reason }] } }, status);

const text = (id: string, msg: string, extra: Record<string, unknown> = {}) => ({
  id,
  snippet: { type: 'textMessageEvent', publishedAt: '2026-11-24T10:00:00Z', displayMessage: msg },
  authorDetails: { displayName: `user-${id}`, ...extra },
});

/** A YouTube that answers from a script; records what was asked. */
function youtube(script: {
  broadcasts?: () => Response;
  messages?: () => Response;
  send?: () => Response;
}) {
  const asked: string[] = [];
  const fetchFn = ((url: string, init?: RequestInit) => {
    asked.push(`${init?.method ?? 'GET'} ${url.split('?')[0] ?? ''}`);
    if (url.includes('/liveBroadcasts'))
      return Promise.resolve(
        script.broadcasts?.() ?? json({ items: [{ id: 'b1', snippet: { liveChatId: 'chat1' } }] }),
      );
    if (init?.method === 'POST') return Promise.resolve(script.send?.() ?? json({}));
    return Promise.resolve(script.messages?.() ?? json({ items: [], pollingIntervalMillis: 1000 }));
  }) as unknown as typeof fetch;
  return { fetchFn, asked };
}

function setup(script: Parameters<typeof youtube>[0], token: () => string | null = () => 'at') {
  const c = clock();
  const yt = youtube(script);
  const events: ChatEvent[] = [];
  let dropped = 0;
  const deps: ProviderDeps = {
    fetch: yt.fetchFn,
    token: () => Promise.resolve(token()),
    dropToken: () => dropped++,
    emit: (e) => events.push(e),
    schedule: c.schedule,
    log: quiet,
  };
  return { chat: new YouTubeChat(deps), c, events, asked: yt.asked, dropped: () => dropped };
}

const statuses = (events: ChatEvent[]) =>
  events.flatMap((e) => (e.type === 'status' ? [e.status] : []));

describe('readItems', () => {
  it('maps messages, roles, paid messages and notices; collects deletions', () => {
    const { messages, removed } = readItems([
      text('1', 'hi', { isChatOwner: true }),
      text('2', 'mod here', { isChatModerator: true, isVerified: true }),
      {
        id: '3',
        snippet: {
          type: 'superChatEvent',
          displayMessage: 'thanks!',
          superChatDetails: { amountDisplayString: '€5.00' },
        },
        authorDetails: { displayName: 'fan', isChatSponsor: true },
      },
      {
        id: '4',
        snippet: { type: 'newSponsorEvent', displayMessage: 'joined' },
        authorDetails: { displayName: 'new' },
      },
      {
        id: '5',
        snippet: { type: 'messageDeletedEvent', messageDeletedDetails: { deletedMessageId: '2' } },
        authorDetails: { displayName: 'mod' },
      },
      { id: '6', snippet: { type: 'pollEvent' }, authorDetails: { displayName: 'x' } },
      { nonsense: true },
    ]);
    expect(messages.map((m) => [m.id, m.role, m.amount, m.notice])).toEqual([
      ['1', 'owner', undefined, undefined],
      ['2', 'moderator', undefined, undefined],
      ['3', 'member', '€5.00', undefined],
      ['4', 'viewer', undefined, true],
    ]);
    expect(messages[1]?.verified).toBe(true);
    expect(messages[0]?.at).toBe(Date.parse('2026-11-24T10:00:00Z'));
    expect(removed).toEqual(['2']);
  });
});

describe('YouTubeChat', () => {
  it('finds the live chat, polls at YouTube’s pace but never faster than the floor', async () => {
    let page = 0;
    const t = setup({
      messages: () =>
        json({
          items: [text(`m${++page}`, 'hello')],
          nextPageToken: `p${page}`,
          pollingIntervalMillis: 1000,
        }),
    });
    t.chat.start();
    await t.c.tick(); // find + first poll
    expect(statuses(t.events)).toEqual(['connecting', 'live']);
    expect(t.events.filter((e) => e.type === 'messages')).toHaveLength(1);
    expect(await t.c.tick()).toBe(MIN_POLL_MS);
    expect(t.asked.filter((a) => a.includes('/liveChat/messages'))).toHaveLength(2);
  });

  it('waits while nothing is live, then picks the chat up', async () => {
    let live = false;
    const t = setup({
      broadcasts: () => json({ items: live ? [{ id: 'b1', snippet: { liveChatId: 'c' } }] : [] }),
    });
    t.chat.start();
    await t.c.tick();
    expect(statuses(t.events).at(-1)).toBe('offline');
    live = true;
    expect(await t.c.tick()).toBe(OFFLINE_CHECK_MS);
    expect(statuses(t.events).at(-1)).toBe('live');
  });

  it('goes back to looking when the broadcast’s chat ends', async () => {
    const t = setup({ messages: () => apiError(403, 'liveChatEnded') });
    t.chat.start();
    await t.c.tick();
    expect(statuses(t.events)).toEqual(['connecting', 'live', 'offline']);
  });

  it('says when the daily allowance is used up', async () => {
    const t = setup({ broadcasts: () => apiError(403, 'quotaExceeded') });
    t.chat.start();
    await t.c.tick();
    expect(statuses(t.events).at(-1)).toBe('quota');
  });

  it('refreshes a refused token once and carries on', async () => {
    let first = true;
    const t = setup({
      broadcasts: () => {
        if (!first) return json({ items: [] });
        first = false;
        return new Response('', { status: 401 });
      },
    });
    t.chat.start();
    await t.c.tick();
    expect(t.dropped()).toBe(1);
    expect(statuses(t.events).at(-1)).toBe('offline');
  });

  it('stops when the account is gone', async () => {
    const t = setup({}, () => null);
    t.chat.start();
    await t.c.tick();
    expect(statuses(t.events)).toEqual(['connecting', null]);
    expect(t.c.pending).toBe(0);
  });

  it('ignores answers that arrive after stop', async () => {
    const t = setup({});
    t.chat.start();
    t.chat.stop();
    await t.c.tick();
    expect(t.events.filter((e) => e.type === 'messages')).toHaveLength(0);
    expect(t.c.pending).toBe(0);
  });

  it('sends to the live chat, and refuses while there is none', async () => {
    const t = setup({});
    expect(await t.chat.send('hi')).toBe(false);
    t.chat.start();
    await t.c.tick();
    expect(await t.chat.send('hi')).toBe(true);
    expect(t.asked).toContain('POST https://www.googleapis.com/youtube/v3/liveChat/messages');
  });
});

describe('ChatHub', () => {
  function accounts(connected: boolean): AccountsLike & { set: (v: boolean) => void } {
    let on = connected;
    const listeners = new Set<() => void>();
    return {
      set: (v) => {
        on = v;
        for (const l of listeners) l();
      },
      status: () => Promise.resolve({ youtube: on ? [{ id: 'A', name: 'ch' }] : [], facebook: [] }),
      accessToken: () => Promise.resolve('at'),
      dropAccess: () => undefined,
      onChange: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  }

  it('follows chat only while watched and while the account is connected', async () => {
    const c = clock();
    const acc = accounts(true);
    const events: ChatEvent[] = [];
    const hub = new ChatHub({
      channelFor: () => Promise.resolve(null),
      accounts: acc,
      fetch: youtube({}).fetchFn,
      post: (e) => events.push(e),
      log: quiet,
      schedule: c.schedule,
    });
    expect(c.pending).toBe(0);
    await hub.watch(true);
    await c.tick();
    expect(statuses(events)).toEqual(['connecting', 'live']);
    expect(await hub.send('hi')).toEqual({ youtube: true });

    acc.set(false);
    await hub.watch(true); // waits for the sync the change started
    expect(statuses(events).at(-1)).toBe(null);
    expect(await hub.send('hi')).toEqual({});
  });
});

describe('ChatHub channels', () => {
  it('follows the channel the stream key belongs to, and moves when that changes', async () => {
    const asked: (string | undefined)[] = [];
    const acc: AccountsLike = {
      status: () =>
        Promise.resolve({
          youtube: [
            { id: 'A', name: 'a' },
            { id: 'B', name: 'b' },
          ],
          facebook: [],
        }),
      accessToken: (_p, id) => {
        asked.push(id);
        return Promise.resolve('at');
      },
      dropAccess: () => undefined,
      onChange: () => () => undefined,
    };
    const c = clock();
    const hub = new ChatHub({
      channelFor: (_p, ids) => Promise.resolve(ids.includes('brand') ? 'B' : null),
      accounts: acc,
      fetch: youtube({}).fetchFn,
      post: () => undefined,
      log: quiet,
      schedule: c.schedule,
    });
    await hub.watch(true, ['brand']);
    await c.tick();
    expect(new Set(asked)).toEqual(new Set(['B']));
    asked.length = 0;
    await hub.watch(true, []); // no key to go by: the first connected channel
    await c.tick();
    expect(new Set(asked)).toEqual(new Set(['A']));
  });
});

describe('ChatHub.send', () => {
  it('a platform that throws (network gone) answers false instead of failing the send', async () => {
    let online = true;
    const acc: AccountsLike = {
      status: () => Promise.resolve({ youtube: [{ id: 'A', name: 'ch' }], facebook: [] }),
      accessToken: () => (online ? Promise.resolve('at') : Promise.reject(new Error('offline'))),
      dropAccess: () => undefined,
      onChange: () => () => undefined,
    };
    const c = clock();
    const hub = new ChatHub({
      channelFor: () => Promise.resolve(null),
      accounts: acc,
      fetch: youtube({}).fetchFn,
      post: () => undefined,
      log: quiet,
      schedule: c.schedule,
    });
    await hub.watch(true);
    await c.tick(); // live: the chat is found
    online = false;
    expect(await hub.send('hi')).toEqual({ youtube: false });
  });
});
