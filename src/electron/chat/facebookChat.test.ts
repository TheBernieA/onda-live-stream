import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import type { ChatEvent, ChatMessage } from '../ipcContract';
import { GRAPH_API } from '../facebook/graph';
import {
  FacebookChat,
  facebookTime,
  POLL_MS,
  readComments,
  WAIT_MS,
  type LiveVideoRef,
} from './facebookChat';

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
    async tick(): Promise<number | undefined> {
      const next = queue.shift();
      next?.fn();
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
      return next?.ms;
    },
  };
}

const comment = (id: string, message: string, from = { id: 'u1', name: 'Ama' }) => ({
  id,
  message,
  created_time: '2026-12-05T12:00:00+0000',
  from,
});

function setup(opts: {
  videos?: () => LiveVideoRef[];
  comments?: () => { status: number; body: unknown };
}) {
  const c = clock();
  const events: ChatEvent[] = [];
  const asked: { method: string; url: string; auth: string | null; body: string }[] = [];
  const chat = new FacebookChat({
    fetch: ((url: string, init?: RequestInit) => {
      asked.push({
        method: init?.method ?? 'GET',
        url,
        auth: new Headers(init?.headers).get('Authorization'),
        body: typeof init?.body === 'string' ? init.body : '',
      });
      const r =
        init?.method === 'POST'
          ? { status: 200, body: { id: 'c-new' } }
          : (opts.comments?.() ?? { status: 200, body: { data: [] } });
      return Promise.resolve(new Response(JSON.stringify(r.body), { status: r.status }));
    }) as typeof fetch,
    token: () => Promise.resolve(null),
    dropToken: () => undefined,
    emit: (e) => events.push(e),
    schedule: c.schedule,
    log: quiet,
    videos: opts.videos ?? (() => [{ videoId: 'v1', pageId: 'p1' }]),
    pageToken: (id) => Promise.resolve(`page-token-${id}`),
  });
  const messages = () =>
    events.flatMap((e) => (e.type === 'messages' ? e.messages : ([] as ChatMessage[])));
  const statuses = () => events.flatMap((e) => (e.type === 'status' ? [e.status] : []));
  return { chat, c, events, asked, messages, statuses };
}

describe('Facebook comments as chat', () => {
  it('reads Facebook’s time and its comments (oldest first, the Page as owner)', () => {
    expect(facebookTime('2026-12-05T12:00:00+0000', 0)).toBe(Date.UTC(2026, 11, 5, 12));
    expect(facebookTime('nonsense', 7)).toBe(7);
    const out = readComments(
      [
        { ...comment('b', 'second'), created_time: '2026-12-05T12:00:05+0000' },
        comment('a', 'first'),
        { id: 'x', message: '   ' },
        { id: 'p', message: 'Thanks for joining', from: { id: 'p1', name: 'Grace' } },
        { id: 'anon', message: 'hello' },
      ],
      'p1',
      Date.UTC(2026, 11, 5, 13),
    );
    expect(out.map((m) => m.id)).toEqual(['a', 'b', 'p', 'anon']);
    expect(out.find((m) => m.id === 'p')?.role).toBe('owner');
    expect(out.find((m) => m.id === 'anon')?.author).toBe('Facebook user');
    expect(out[0]).toMatchObject({ platform: 'facebook', author: 'Ama', role: 'viewer' });
  });

  it('follows the live video’s comments with the Page’s token, each passed on once', async () => {
    let data = [comment('c1', 'hi')];
    const { chat, c, asked, messages, statuses } = setup({
      comments: () => ({ status: 200, body: { data } }),
    });
    chat.start();
    await c.tick();
    expect(asked[0]?.url.startsWith(`${GRAPH_API}/v1/comments?`)).toBe(true);
    expect(asked[0]?.auth).toBe('Bearer page-token-p1');
    expect(messages().map((m) => m.text)).toEqual(['hi']);
    expect(statuses().at(-1)).toBe('live');
    data = [comment('c2', 'amen'), comment('c1', 'hi')];
    expect(await c.tick()).toBe(POLL_MS);
    expect(messages().map((m) => m.text)).toEqual(['hi', 'amen']);
    chat.stop();
  });

  it('waits (without asking Facebook) while nothing is live on a Page', async () => {
    let videos: LiveVideoRef[] = [];
    const { chat, c, asked, statuses } = setup({ videos: () => videos });
    chat.start();
    await c.tick();
    expect(statuses().at(-1)).toBe('offline');
    expect(asked).toHaveLength(0);
    videos = [{ videoId: 'v1', pageId: 'p1' }];
    expect(await c.tick()).toBe(WAIT_MS);
    expect(statuses().at(-1)).toBe('live');
    chat.stop();
  });

  it('says when Facebook didn’t allow reading the comments', async () => {
    const { chat, c, statuses } = setup({
      comments: () => ({ status: 403, body: { error: { code: 10, type: 'OAuthException' } } }),
    });
    chat.start();
    await c.tick();
    expect(statuses().at(-1)).toBe('noPermission');
    chat.stop();
  });

  it('replies as the Page on the live video', async () => {
    const { chat, asked } = setup({});
    expect(await chat.send('  Welcome!  ')).toBe(true);
    expect(asked[0]).toMatchObject({
      method: 'POST',
      url: `${GRAPH_API}/v1/comments`,
      auth: 'Bearer page-token-p1',
    });
    expect(new URLSearchParams(asked[0]?.body).get('message')).toBe('Welcome!');
    expect(await chat.send('   ')).toBe(false);
  });
});
