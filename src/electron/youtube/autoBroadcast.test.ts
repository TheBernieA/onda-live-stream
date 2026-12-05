import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import type { YouTubeEventResult } from '../ipcContract';
import { AutoBroadcast, eventTitle, whyNoNotifications } from './autoBroadcast';

const quiet: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  child: () => quiet,
};

type Broadcast = { id: string; state: string; bound?: string; privacy?: string; kids?: boolean };

/** A pretend YouTube: its broadcasts, what it was asked to do, and an optional refusal. */
function setup(
  o: { broadcasts?: Broadcast[]; refuse?: string; streamActive?: boolean; kids?: boolean } = {},
) {
  const broadcasts: Broadcast[] = [...(o.broadcasts ?? [])];
  const calls: string[] = [];
  const bodies: unknown[] = [];
  const posted: YouTubeEventResult[] = [];
  let now = 1_000_000;
  const json = (body: unknown, status = 200): Promise<Response> =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  const fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const u = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${u.pathname.replace('/youtube/v3/', '')}`);
    if (method === 'POST' && o.refuse)
      return json({ error: { errors: [{ reason: o.refuse }] } }, 403);
    if (u.pathname.endsWith('/liveBroadcasts') && method === 'GET')
      return json({
        items: broadcasts.map((b) => ({
          id: b.id,
          status: { lifeCycleStatus: b.state, privacyStatus: b.privacy, madeForKids: b.kids },
          contentDetails: b.bound ? { boundStreamId: b.bound } : {},
        })),
      });
    if (u.pathname.endsWith('/liveBroadcasts') && method === 'POST') {
      const body = JSON.parse(init?.body as string) as { status: { privacyStatus: string } };
      bodies.push(body);
      const b = {
        id: `new${broadcasts.length}`,
        state: 'created',
        privacy: body.status.privacyStatus,
        kids: o.kids ?? false,
      };
      broadcasts.push(b);
      return json({ id: b.id, status: { privacyStatus: b.privacy, madeForKids: b.kids } });
    }
    if (u.pathname.endsWith('/liveBroadcasts/bind')) {
      const b = broadcasts.find((x) => x.id === u.searchParams.get('id'));
      if (b) Object.assign(b, { bound: u.searchParams.get('streamId'), state: 'ready' });
      return json({ id: b?.id });
    }
    if (u.pathname.endsWith('/liveBroadcasts/transition')) {
      const b = broadcasts.find((x) => x.id === u.searchParams.get('id'));
      if (b) b.state = u.searchParams.get('broadcastStatus') ?? b.state;
      return json({ id: b?.id });
    }
    if (u.pathname.endsWith('/liveStreams'))
      return json({ items: [{ status: { streamStatus: o.streamActive ? 'active' : 'ready' } }] });
    return json({}, 404);
  };
  const auto = new AutoBroadcast({
    channels: () =>
      Promise.resolve([
        { state: 'channel', platform: 'youtube', id: 'C', name: 'The Gospel Song', streamId: 'S1' },
      ]),
    accessToken: () => Promise.resolve('token'),
    fetch,
    post: (r) => posted.push(r),
    log: quiet,
    now: () => now,
    wait: () => Promise.resolve(),
  });
  const info = {
    title: 'Sunday worship',
    description: 'Join us',
    privacy: 'public' as const,
    latency: 'low' as const,
  };
  return {
    auto,
    info,
    broadcasts,
    calls,
    bodies,
    posted,
    later: (ms: number) => (now += ms),
    settle: () => new Promise((r) => setTimeout(r, 0)),
  };
}

const endAll = (list: Broadcast[]): void => {
  for (const b of list) b.state = 'complete';
};

describe('the YouTube event for a stream', () => {
  it('makes one when the key has none, binds the key, and starts it if auto-start doesn’t', async () => {
    const t = setup({ streamActive: true });
    await t.auto.prepare(['d1'], t.info);
    await t.settle();
    expect(t.calls.filter((c) => c.startsWith('POST'))).toEqual([
      'POST liveBroadcasts',
      'POST liveBroadcasts/bind',
      'POST liveBroadcasts/transition',
    ]);
    expect(t.bodies[0]).toMatchObject({
      snippet: { title: 'Sunday worship', description: 'Join us' },
      status: { privacyStatus: 'public' },
      contentDetails: { enableAutoStart: true, enableAutoStop: false, latencyPreference: 'low' },
    });
    expect(t.broadcasts[0]).toMatchObject({ bound: 'S1', state: 'live' });
    expect(t.posted).toEqual([
      { state: 'created', channel: 'The Gospel Song', privacy: 'public', videoId: 'new0' },
    ]);
  });

  it('uses each destination’s own privacy and delay', async () => {
    const t = setup();
    await t.auto.prepare(['d1'], t.info, (id) =>
      id === 'd1'
        ? { privacy: 'unlisted', latency: 'ultraLow' }
        : { privacy: 'public', latency: 'low' },
    );
    expect(t.bodies[0]).toMatchObject({
      status: { privacyStatus: 'unlisted' },
      contentDetails: { latencyPreference: 'ultraLow' },
    });
  });

  it('uses an event already set up on the key, and makes nothing', async () => {
    const t = setup({ broadcasts: [{ id: 'mine', state: 'ready', bound: 'S1' }] });
    await t.auto.prepare(['d1'], t.info);
    expect(t.calls.some((c) => c.startsWith('POST'))).toBe(false);
    expect(t.posted).toEqual([{ state: 'existing', channel: 'The Gospel Song' }]);
  });

  it('ignores finished events and ones on other keys', async () => {
    const t = setup({
      broadcasts: [
        { id: 'old', state: 'complete', bound: 'S1' },
        { id: 'other', state: 'ready', bound: 'S2' },
      ],
    });
    await t.auto.prepare(['d1'], t.info);
    expect(t.posted[0]?.state).toBe('created');
  });

  it('ends the events it made when the stream ends, not ones it found', async () => {
    const t = setup();
    await t.auto.prepare(['d1'], t.info);
    await t.auto.finish();
    expect(t.broadcasts[0]?.state).toBe('complete');

    const found = setup({ broadcasts: [{ id: 'mine', state: 'live', bound: 'S1' }] });
    await found.auto.prepare(['d1'], found.info);
    await found.auto.finish();
    expect(found.broadcasts[0]?.state).toBe('live');
  });

  it('makes one again mid-stream when YouTube says the key feeds none, not too often', async () => {
    const t = setup();
    await t.auto.prepare(['d1'], t.info);
    endAll(t.broadcasts); // ended in YouTube Studio
    t.auto.heal({ id: 'C', name: 'The Gospel Song' }, 'S1');
    t.auto.heal({ id: 'C', name: 'The Gospel Song' }, 'S1');
    await t.auto.prepare(['d1'], t.info); // after the queue: the new one is there
    expect(t.bodies).toHaveLength(2);
    // Quietly: only the first going-live and the remade one are announced, not the re-check.
    expect(t.posted.map((p) => p.state)).toEqual(['created', 'created', 'existing']);
  });

  it('says why when YouTube refuses', async () => {
    const t = setup({ refuse: 'liveStreamingNotEnabled' });
    await t.auto.prepare(['d1'], t.info);
    expect(t.posted[0]).toMatchObject({ state: 'failed' });
    expect(t.posted[0]?.state === 'failed' && t.posted[0].reason).toMatch(/isn’t enabled/);
  });

  it('says so when the key is from a channel Onda isn’t connected to', async () => {
    const posted: YouTubeEventResult[] = [];
    const auto = new AutoBroadcast({
      channels: () => Promise.resolve([{ state: 'other' }]),
      accessToken: () => Promise.resolve('token'),
      fetch: () => Promise.reject(new Error('no calls expected')),
      post: (r) => posted.push(r),
      log: quiet,
    });
    await auto.prepare(['d1'], { title: '', description: '' });
    expect(posted[0]).toMatchObject({ state: 'failed' });
  });

  it('gives an untitled stream a dated title', () => {
    expect(eventTitle('', new Date('2026-11-27T10:00:00Z'))).toBe('Live stream · 27 Nov 2026');
    expect(eventTitle('<b>Hi</b>', new Date())).toBe('bHi/b');
  });
});

describe('whether subscribers are told the stream went live', () => {
  it('not for made-for-kids, unlisted or private events', () => {
    expect(whyNoNotifications({ privacyStatus: 'public', madeForKids: true })).toBe('madeForKids');
    expect(whyNoNotifications({ privacyStatus: 'unlisted', madeForKids: false })).toBe('unlisted');
    expect(whyNoNotifications({ privacyStatus: 'private' })).toBe('private');
    expect(whyNoNotifications({ privacyStatus: 'public', madeForKids: false })).toBeUndefined();
    expect(whyNoNotifications(undefined)).toBeUndefined();
  });

  it('says so when the event Onda made is made for kids (the channel’s default audience)', async () => {
    const t = setup({ kids: true });
    await t.auto.prepare(['d1'], t.info);
    expect(t.posted[0]).toMatchObject({ state: 'created', silent: 'madeForKids' });
  });

  it('says so about an event already on the key that is unlisted', async () => {
    const t = setup({
      broadcasts: [{ id: 'b1', state: 'ready', bound: 'S1', privacy: 'unlisted' }],
    });
    await t.auto.prepare(['d1'], t.info);
    expect(t.posted).toEqual([
      { state: 'existing', channel: 'The Gospel Song', silent: 'unlisted' },
    ]);
  });

  it('a public event that isn’t for kids says nothing more', async () => {
    const t = setup();
    await t.auto.prepare(['d1'], t.info);
    expect(t.posted[0]).not.toHaveProperty('silent');
  });
});
