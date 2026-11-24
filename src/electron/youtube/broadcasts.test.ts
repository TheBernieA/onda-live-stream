import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import type { LiveStats } from '../ipcContract';
import { broadcastStats, findLiveBroadcast, keyOnChannel, type YouTubeGet } from './broadcasts';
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

  it('a stream key is on the channel when one of its streams has that name', async () => {
    const { get } = api({
      '/liveStreams': { items: [{ cdn: { ingestionInfo: { streamName: 'abcd-1234' } } }] },
    });
    expect(await keyOnChannel(get, ' abcd-1234 ')).toBe(true);
    expect(await keyOnChannel(get, 'zzzz-9999')).toBe(false);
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
  it('nothing live and the key is another channel’s: says so', async () => {
    const posted: LiveStats[] = [];
    let tick: (() => void) | null = null;
    const answers: Record<string, unknown> = {
      '/liveStreams': { items: [{ cdn: { ingestionInfo: { streamName: 'mine-key' } } }] },
    };
    const svc = new LiveStatsService({
      accessToken: () => Promise.resolve('t'),
      dropToken: () => undefined,
      fetch: ((url: string) => {
        const key = Object.keys(answers).find((k) => url.includes(k));
        return Promise.resolve(
          new Response(JSON.stringify(key ? answers[key] : { items: [] }), { status: 200 }),
        );
      }) as unknown as typeof fetch,
      keys: () => Promise.resolve(['brand-account-key']),
      post: (s) => posted.push(s),
      log: quiet,
      schedule: (fn) => {
        tick = fn;
        return () => undefined;
      },
    });
    svc.follow(true);
    (tick as (() => void) | null)?.();
    await new Promise((r) => setTimeout(r, 0));
    expect(posted.at(-1)?.state).toBe('otherChannel');
    svc.follow(false);
    expect(posted.at(-1)?.state).toBe('off');
  });
});
