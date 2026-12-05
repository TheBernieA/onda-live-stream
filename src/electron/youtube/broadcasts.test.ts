import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import type { KeyChannel, LiveStats } from '../ipcContract';
import { broadcastStats, channelStreams, findLiveBroadcast, ingestView } from './broadcasts';
import type { YouTubeGet } from './client';
import { LiveStatsService } from './liveStats';

/** A YouTube answering by URL; records the calls. */
function api(answers: Record<string, unknown>): { get: YouTubeGet; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    get: (url) => {
      calls.push(url);
      const key = Object.keys(answers).find((k) => url.includes(k));
      return Promise.resolve(key ? answers[key] : { items: [] });
    },
  };
}

describe('findLiveBroadcast', () => {
  it('takes the active broadcast (preferring one with a chat)', async () => {
    const { get } = api({
      'broadcastStatus=active': {
        items: [{ id: 'a' }, { id: 'b', snippet: { liveChatId: 'chat-b' } }],
      },
    });
    expect(await findLiveBroadcast(get)).toEqual({ id: 'b', liveChatId: 'chat-b' });
  });

  it('falls back to the channel’s own broadcasts for a live "Stream now" one', async () => {
    const { get, calls } = api({
      'mine=true': {
        items: [
          { id: 'old', status: { lifeCycleStatus: 'complete' } },
          { id: 'now', status: { lifeCycleStatus: 'live' }, snippet: { liveChatId: 'c' } },
        ],
      },
    });
    expect(await findLiveBroadcast(get)).toEqual({ id: 'now', liveChatId: 'c' });
    expect(calls).toHaveLength(2);
  });

  it('null when nothing is on air', async () => {
    const { get } = api({
      'mine=true': { items: [{ id: 'x', status: { lifeCycleStatus: 'ready' } }] },
    });
    expect(await findLiveBroadcast(get)).toBeNull();
  });
});

describe('readings', () => {
  it('viewers and likes as numbers; hidden likes are null', async () => {
    const { get } = api({
      '/videos': {
        items: [{ liveStreamingDetails: { concurrentViewers: '42' }, statistics: {} }],
      },
    });
    expect(await broadcastStats(get, 'v')).toEqual({ viewers: 42, likes: null });
  });

  it('a channel’s reusable stream keys, by name', async () => {
    const { get } = api({
      '/liveStreams': {
        items: [
          {
            id: 's1',
            snippet: { title: 'Default stream key' },
            cdn: { ingestionInfo: { streamName: 'abcd-1234' } },
          },
          {
            id: 's2',
            cdn: { ingestionInfo: { streamName: 'once' } },
            contentDetails: { isReusable: false },
          },
          { id: 's3', snippet: { title: ' ' }, cdn: { ingestionInfo: { streamName: 'efgh' } } },
          { id: 's4', snippet: { title: 'No key yet' } },
        ],
      },
    });
    expect(await channelStreams(get)).toEqual([
      { id: 's1', title: 'Default stream key', key: 'abcd-1234' },
      { id: 's3', title: 'Stream key', key: 'efgh' },
    ]);
  });

  it('reads every page of keys, with when each was made, and keeps them if a later page fails', async () => {
    const asked: string[] = [];
    const page = (n: number, next?: string) => ({
      ...(next ? { nextPageToken: next } : {}),
      items: [
        {
          id: `k${n}`,
          snippet: { title: `key ${n}`, publishedAt: `2026-0${n}-01T00:00:00Z` },
          cdn: { ingestionInfo: { streamName: `secret-${n}` } },
        },
      ],
    });
    const get: YouTubeGet = (url) => {
      asked.push(url);
      return Promise.resolve(url.includes('pageToken=p2') ? page(2) : page(1, 'p2'));
    };
    const keys = await channelStreams(get);
    expect(asked).toHaveLength(2);
    expect(asked[0]).not.toContain('status');
    expect(keys.map((k) => k.id)).toEqual(['k1', 'k2']);
    expect(keys[1]).toMatchObject({ created: Date.UTC(2026, 1, 1) });
    // YouTube failing on a later page: the first page's keys still come back.
    const failing: YouTubeGet = (url) =>
      url.includes('pageToken')
        ? Promise.reject(new Error('backendError'))
        : Promise.resolve(page(1, 'p2'));
    expect((await channelStreams(failing)).map((k) => k.id)).toEqual(['k1']);
  });
});

const quiet: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  child: () => quiet,
};

describe('LiveStatsService', () => {
  function service(channels: KeyChannel[], answers: Record<string, unknown> = {}) {
    const posted: LiveStats[] = [];
    let tick: (() => void) | null = null;
    const svc = new LiveStatsService({
      channels: () => Promise.resolve(channels),
      accessToken: (id) => Promise.resolve(`token-${id}`),
      dropToken: () => undefined,
      fetch: ((url: string, init?: RequestInit) => {
        const auth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? '';
        const key = Object.keys(answers).find((k) => `${auth} ${url}`.includes(k));
        return Promise.resolve(
          new Response(JSON.stringify(key ? answers[key] : { items: [] }), { status: 200 }),
        );
      }) as unknown as typeof fetch,
      post: (s) => posted.push(s),
      log: quiet,
      schedule: (fn) => {
        tick = fn;
        return () => undefined;
      },
    });
    const step = async (): Promise<LiveStats | undefined> => {
      tick?.();
      await new Promise((r) => setTimeout(r, 0));
      return posted.at(-1);
    };
    return { svc, posted, step };
  }

  it('the key is from a channel Onda isn’t connected to: says so', async () => {
    const t = service([{ state: 'other' }]);
    t.svc.follow(true);
    expect((await t.step())?.state).toBe('otherChannel');
    t.svc.follow(false);
    expect(t.posted.at(-1)?.state).toBe('off');
  });

  it('reads the key’s own channel, adding up several', async () => {
    const live = (id: string) => ({ items: [{ id, status: { lifeCycleStatus: 'live' } }] });
    const t = service(
      [
        { state: 'channel', platform: 'youtube', id: 'A', name: 'A' },
        { state: 'channel', platform: 'youtube', id: 'B', name: 'B' },
      ],
      {
        'token-A https://www.googleapis.com/youtube/v3/liveBroadcasts': live('va'),
        'token-B https://www.googleapis.com/youtube/v3/liveBroadcasts': live('vb'),
        'id=va': {
          items: [
            { liveStreamingDetails: { concurrentViewers: '3' }, statistics: { likeCount: '1' } },
          ],
        },
        'id=vb': { items: [{ liveStreamingDetails: { concurrentViewers: '4' }, statistics: {} }] },
      },
    );
    t.svc.follow(true);
    expect(await t.step()).toEqual({
      platform: 'youtube',
      state: 'live',
      viewers: 7,
      likes: 1,
      // Each channel's own, for its destination.
      byChannel: { A: { viewers: 3, likes: 1 }, B: { viewers: 4, likes: null } },
    });
  });
});

describe('ingestView: what YouTube sees of a stream key', () => {
  it('its stream status and health, and the broadcast bound to it', async () => {
    const { get, calls } = api({
      '/liveStreams': {
        items: [
          {
            status: {
              streamStatus: 'active',
              healthStatus: {
                status: 'bad',
                configurationIssues: [
                  { type: 'bitrateLow', severity: 'warning' },
                  { type: 'gopSizeOver', severity: 'info' },
                ],
              },
            },
          },
        ],
      },
      '/liveBroadcasts': {
        items: [
          { status: { lifeCycleStatus: 'complete' }, contentDetails: { boundStreamId: 'S' } },
          { status: { lifeCycleStatus: 'live' }, contentDetails: { boundStreamId: 'other' } },
          {
            status: { lifeCycleStatus: 'ready', privacyStatus: 'public' },
            contentDetails: { boundStreamId: 'S', enableAutoStart: false },
          },
        ],
      },
    });
    expect(await ingestView(get, 'S')).toEqual({
      stream: 'active',
      health: 'bad',
      issues: ['bitrateLow'],
      broadcast: 'ready',
      privacy: 'public',
      autoStart: false,
      others: ['live (another key)'],
    });
    expect(calls[0]).toContain('id=S');
  });

  it('nothing known: all null', async () => {
    const { get } = api({});
    expect(await ingestView(get, 'S')).toEqual({
      stream: null,
      health: null,
      issues: [],
      broadcast: null,
      privacy: null,
      autoStart: null,
      others: [],
    });
  });
});
