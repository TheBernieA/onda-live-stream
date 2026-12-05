import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import type { LiveStats } from '../ipcContract';
import { GRAPH_API } from './graph';
import { FacebookStats } from './liveStats';

const quiet = {
  info: () => undefined,
  warn: () => undefined,
} as unknown as Logger;

function setup(
  videos: { videoId: string; pageId: string }[],
  reply: (url: string) => { status: number; body: unknown },
) {
  const posted: LiveStats[] = [];
  const asked: { url: string; auth: string | null }[] = [];
  const stats = new FacebookStats({
    videos: () => videos,
    pageToken: (id) => Promise.resolve(`page-token-${id}`),
    fetch: (url, init) => {
      asked.push({ url, auth: new Headers(init?.headers).get('Authorization') });
      const r = reply(url);
      return Promise.resolve(new Response(JSON.stringify(r.body), { status: r.status }));
    },
    post: (s) => posted.push(s),
    log: quiet,
  });
  return { stats, posted, asked };
}

const facebook =
  (o: { views?: Record<string, number>; reactions?: number | 'refused' } = {}) =>
  (url: string) => {
    if (url.includes('?fields=live_views,video')) {
      const id = url.slice(GRAPH_API.length + 1).split('?')[0] ?? '';
      return {
        status: 200,
        body: { live_views: o.views?.[id] ?? 12, video: { id: `vod-${id}` } },
      };
    }
    if (url.includes('/reactions'))
      return o.reactions === 'refused'
        ? { status: 403, body: { error: { code: 10 } } }
        : { status: 200, body: { data: [], summary: { total_count: o.reactions ?? 5 } } };
    return { status: 404, body: {} };
  };

describe('Facebook viewers and reactions', () => {
  it('reads the live video’s viewers and the reactions on the video behind it', async () => {
    const { stats, asked } = setup([{ videoId: 'v1', pageId: 'p1' }], facebook());
    expect(await stats.read()).toEqual({
      platform: 'facebook',
      state: 'live',
      viewers: 12,
      likes: 5,
      byChannel: { p1: { viewers: 12, likes: 5 } },
    });
    expect(asked[0]).toEqual({
      url: `${GRAPH_API}/v1?fields=live_views,video`,
      auth: 'Bearer page-token-p1',
    });
    expect(asked[1]?.url).toBe(`${GRAPH_API}/vod-v1/reactions?summary=total_count&limit=0`);
  });

  it('adds up every Page streamed to', async () => {
    const { stats } = setup(
      [
        { videoId: 'v1', pageId: 'p1' },
        { videoId: 'v2', pageId: 'p2' },
      ],
      facebook({ views: { v1: 10, v2: 3 } }),
    );
    expect(await stats.read()).toMatchObject({
      viewers: 13,
      likes: 10,
      byChannel: { p1: { viewers: 10, likes: 5 }, p2: { viewers: 3, likes: 5 } },
    });
  });

  it('keeps the viewers when the reactions can’t be read', async () => {
    const { stats } = setup([{ videoId: 'v1', pageId: 'p1' }], facebook({ reactions: 'refused' }));
    expect(await stats.read()).toMatchObject({ state: 'live', viewers: 12, likes: null });
  });

  it('says when there is no live video yet, and clears when the stream stops', async () => {
    const { stats, posted } = setup([], facebook());
    expect((await stats.read()).state).toBe('noBroadcast');
    stats.follow(true);
    stats.follow(false);
    expect(posted.at(-1)).toMatchObject({ platform: 'facebook', state: 'off' });
  });
});
