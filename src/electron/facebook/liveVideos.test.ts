import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import type { FacebookLiveResult } from '../ipcContract';
import { GRAPH_API } from './graph';
import { FacebookLive, streamKeyOf } from './liveVideos';

const KEY = 'FB-1234567890-0-AbCdEfGhIjKlMnOp';
const lines: string[] = [];
const log = {
  info: (m: string, d?: unknown) => lines.push(`${m} ${JSON.stringify(d ?? {})}`),
  warn: (m: string, d?: unknown) => lines.push(`${m} ${JSON.stringify(d ?? {})}`),
} as unknown as Logger;

interface Call {
  url: string;
  method: string;
  auth: string | null;
  body: string;
}

function setup(reply: (url: string, method: string) => { status: number; body: unknown }) {
  const calls: Call[] = [];
  const posted: FacebookLiveResult[] = [];
  const live = new FacebookLive({
    pageToken: (id) => Promise.resolve(id === 'gone' ? null : `page-token-${id}`),
    fetch: (url, init) => {
      const method = init?.method ?? 'GET';
      calls.push({
        url,
        method,
        auth: new Headers(init?.headers).get('Authorization'),
        body: typeof init?.body === 'string' ? init.body : '',
      });
      const r = reply(url, method);
      return Promise.resolve(new Response(JSON.stringify(r.body), { status: r.status }));
    },
    post: (r) => posted.push(r),
    log,
  });
  return { live, calls, posted };
}

const made = () => ({
  status: 200,
  body: {
    id: 'video-1',
    secure_stream_url: `rtmps://live-api-s.facebook.com:443/rtmp/${KEY}`,
  },
});

describe('streamKeyOf', () => {
  it('takes the key from a live video address', () => {
    expect(streamKeyOf(`rtmps://live-api-s.facebook.com:443/rtmp/${KEY}`)).toBe(KEY);
    expect(streamKeyOf('rtmps://example.com/live')).toBeNull();
    expect(streamKeyOf('rtmps://x/rtmp/')).toBeNull();
  });
});

describe('FacebookLive', () => {
  it('makes a live video on the Page and hands its key to the stream', async () => {
    const { live, calls, posted } = setup(made);
    await live.prepare([{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace Church' }], {
      title: 'Sunday service',
      description: 'Welcome',
    });
    expect(live.keyFor('d1')).toBe(KEY);
    expect(calls[0]?.url).toBe(`${GRAPH_API}/p1/live_videos`);
    expect(calls[0]?.auth).toBe('Bearer page-token-p1');
    expect(new URLSearchParams(calls[0]?.body)).toEqual(
      new URLSearchParams({ status: 'LIVE_NOW', title: 'Sunday service', description: 'Welcome' }),
    );
    expect(posted).toEqual([{ state: 'created', page: 'Grace Church', videoId: 'video-1' }]);
    // The token and the key are never in a log line.
    expect(lines.join('\n')).not.toContain(KEY);
    expect(lines.join('\n')).not.toContain('page-token');
  });

  it('keeps the same live video through a restart, and ends it when the stream ends', async () => {
    const { live, calls } = setup(made);
    const t = [{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace Church' }];
    await live.prepare(t, { title: '', description: '' });
    await live.prepare(t, { title: '', description: '' });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toBe('status=LIVE_NOW');
    await live.finish();
    expect(calls[1]?.url).toBe(`${GRAPH_API}/video-1`);
    expect(calls[1]?.body).toBe('end_live_video=true');
    expect(live.keyFor('d1')).toBeNull();
  });

  it('says why a Page could not go live, and leaves it without a key', async () => {
    const { live, posted } = setup(() => ({
      status: 403,
      body: {
        error: { code: 200, type: 'OAuthException', message: 'The Page needs 100 followers' },
      },
    }));
    await live.prepare(
      [
        { destinationId: 'd1', pageId: 'p1', pageName: 'Grace Church' },
        { destinationId: 'd2', pageId: 'gone', pageName: 'Old Page' },
      ],
      { title: 'x', description: '' },
    );
    expect(live.keyFor('d1')).toBeNull();
    expect(posted.map((p) => p.state)).toEqual(['failed', 'failed']);
    expect(posted[0]?.state === 'failed' && posted[0].reason).toMatch(/permission/);
    expect(posted[1]?.state === 'failed' && posted[1].reason).toMatch(/Connect Facebook again/);
    // Facebook's explanation is in the log (codes alone don't say why), never a token; the page
    // gets Onda's own words.
    expect(lines.join('\n')).toContain('The Page needs 100 followers');
    expect(lines.join('\n')).not.toContain('page-token');
    expect(posted[0]?.state === 'failed' && posted[0].reason).not.toContain('100 followers');
  });
});

describe('FacebookLive.update (stream info)', () => {
  const info = { title: 'Sunday', description: 'Join us', thumbnailId: 'pic' };
  const image = () => Promise.resolve({ bytes: Buffer.from([1, 2, 3]), mime: 'image/jpeg' });
  const target = [{ destinationId: 'd1', pageId: 'p1' }];

  it('live, but Facebook refused the live video: says so, not "when you go live"', async () => {
    const { live } = setup(() => ({ status: 403, body: { error: { code: 200 } } }));
    await live.prepare([{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace' }], info);
    const [r] = await live.update(target, info, image);
    expect(r).toMatchObject({ state: 'failed' });
    expect(r?.reason).toMatch(/refused to make the Page’s live video/);
  });

  it('before going live, says it is applied when the stream starts', async () => {
    const { live, calls } = setup(made);
    expect(await live.update(target, info, image)).toEqual([
      expect.objectContaining({ platform: 'facebook', channelId: 'p1', state: 'noBroadcast' }),
    ]);
    expect(calls).toHaveLength(0);
  });

  /** Facebook, as far as these tests go: it keeps what it's sent unless told otherwise. */
  const facebook =
    (o: { title?: string; preferred?: boolean; thumbnails?: number } = {}) =>
    (url: string) =>
      url.endsWith('/p1/live_videos')
        ? made()
        : url.includes('?fields=title,description,video')
          ? {
              status: 200,
              body: {
                title: o.title ?? 'Sunday',
                description: 'Join us',
                video: { id: 'vod-9' },
              },
            }
          : url.includes('/thumbnails?fields=')
            ? { status: 200, body: { data: [{ is_preferred: o.preferred ?? true }] } }
            : url.endsWith('/thumbnails') && o.thumbnails
              ? { status: o.thumbnails, body: { error: { code: 200, type: 'OAuthException' } } }
              : { status: 200, body: { success: true } };

  it('while live, sets title and description, and the thumbnail on the video behind it, and checks Facebook kept them', async () => {
    const { live, calls } = setup(facebook());
    await live.prepare([{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace' }], info);
    const [r] = await live.update(target, info, image);
    expect(r).toMatchObject({ state: 'applied', applied: ['title', 'description', 'thumbnail'] });
    expect(calls[1]?.url).toBe(`${GRAPH_API}/video-1`);
    expect(new URLSearchParams(calls[1]?.body).get('title')).toBe('Sunday');
    expect(calls[2]?.url).toBe(`${GRAPH_API}/video-1?fields=title,description,video`);
    expect(calls[3]?.url).toBe(`${GRAPH_API}/vod-9/thumbnails`);
    expect(calls[3]?.auth).toBe('Bearer page-token-p1');
    expect(calls[4]?.url).toBe(`${GRAPH_API}/vod-9/thumbnails?fields=is_preferred`);
  });

  it('a thumbnail Facebook refuses still leaves title and description applied', async () => {
    const { live } = setup(facebook({ thumbnails: 403 }));
    await live.prepare([{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace' }], info);
    const [r] = await live.update(target, info, image);
    expect(r).toMatchObject({ state: 'partly', applied: ['title', 'description'] });
    expect(r?.reason).toMatch(/thumbnail/);
  });

  it('says so when Facebook did not keep the title', async () => {
    const { live } = setup(facebook({ title: 'Old title' }));
    await live.prepare([{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace' }], info);
    const [r] = await live.update(target, info, image);
    expect(r).toMatchObject({ state: 'partly', applied: ['description', 'thumbnail'] });
    expect(r?.reason).toContain('Old title');
  });

  it('says so when the thumbnail went up but is not the one shown', async () => {
    const { live } = setup(facebook({ preferred: false }));
    await live.prepare([{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace' }], info);
    const [r] = await live.update(target, info, image);
    expect(r).toMatchObject({ state: 'partly', applied: ['title', 'description'] });
    expect(r?.reason).toMatch(/isn’t showing it/);
  });

  it('cuts a title to the 254 characters Facebook takes', async () => {
    const { live, calls } = setup(made);
    await live.prepare([{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace' }], {
      title: 'x'.repeat(300),
      description: '',
    });
    expect(new URLSearchParams(calls[0]?.body).get('title')).toHaveLength(254);
  });
});

describe('FacebookLive drafts (checking before going live)', () => {
  const info = { title: 'Sunday', description: 'Join us', thumbnailId: null };
  const target = [{ destinationId: 'd1', pageId: 'p1' }];
  const page = [{ destinationId: 'd1', pageId: 'p1', pageName: 'Grace' }];
  const noImage = () => Promise.resolve(null);
  /** Facebook: makes video-1 (then video-2), keeps what it's sent, gives a permalink. */
  const facebook = (o: { publish?: number } = {}) => {
    let n = 0;
    return (url: string, method: string) => {
      if (url.endsWith('/live_videos')) {
        n += 1;
        return {
          status: 200,
          body: {
            id: `video-${n}`,
            secure_stream_url: `rtmps://live-api-s.facebook.com:443/rtmp/${KEY}`,
          },
        };
      }
      if (url.includes('?fields=permalink_url'))
        return { status: 200, body: { permalink_url: '/GracePage/videos/123/' } };
      if (url.includes('?fields=title,description,video'))
        return { status: 200, body: { title: 'Sunday', description: 'Join us' } };
      if (method === 'POST' && url.endsWith('/video-1') && o.publish)
        return { status: o.publish, body: { error: { code: 100 } } };
      return { status: 200, body: { success: true } };
    };
  };
  const bodyOf = (c: Call | undefined) => Object.fromEntries(new URLSearchParams(c?.body));

  it('Apply before going live makes an unpublished draft with the info, and says where to see it', async () => {
    const { live, calls } = setup(facebook());
    const [r] = await live.update(target, info, noImage, { draft: true });
    expect(calls[0]?.url).toBe(`${GRAPH_API}/p1/live_videos`);
    expect(bodyOf(calls[0])).toMatchObject({ status: 'UNPUBLISHED', title: 'Sunday' });
    expect(r).toMatchObject({
      state: 'applied',
      applied: ['title', 'description'],
      draft: { link: 'https://www.facebook.com/GracePage/videos/123/' },
    });
    // A draft's key is never streamed to.
    expect(live.keyFor('d1')).toBeNull();
    expect(live.hasDrafts).toBe(true);
    // Applying again updates the same draft.
    await live.update(target, info, noImage, { draft: true });
    expect(calls.filter((c) => c.url.endsWith('/live_videos'))).toHaveLength(1);
  });

  it('going live publishes the same draft (what was checked is what goes out)', async () => {
    const { live, calls } = setup(facebook());
    await live.update(target, info, noImage, { draft: true });
    await live.prepare(page, { title: 'Sunday service', description: 'Join us' });
    const publish = calls.at(-1);
    expect(publish?.url).toBe(`${GRAPH_API}/video-1`);
    expect(bodyOf(publish)).toMatchObject({ status: 'LIVE_NOW', title: 'Sunday service' });
    expect(calls.filter((c) => c.url.endsWith('/live_videos'))).toHaveLength(1);
    expect(live.keyFor('d1')).toBe(KEY);
    expect(live.hasDrafts).toBe(false);
  });

  it('a draft Facebook won’t publish is deleted and a new live video made', async () => {
    const { live, calls } = setup(facebook({ publish: 400 }));
    await live.update(target, info, noImage, { draft: true });
    await live.prepare(page, info);
    expect(calls.some((c) => c.method === 'DELETE' && c.url === `${GRAPH_API}/video-1`)).toBe(true);
    expect(bodyOf(calls.at(-1))).toMatchObject({ status: 'LIVE_NOW' });
    expect(live.keyFor('d1')).toBe(KEY);
  });

  it('ending a stream keeps unused drafts; quitting deletes them', async () => {
    const { live, calls } = setup(facebook());
    await live.update(target, info, noImage, { draft: true });
    await live.finish();
    expect(live.hasDrafts).toBe(true);
    await live.discardDrafts();
    expect(live.hasDrafts).toBe(false);
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', url: `${GRAPH_API}/video-1` });
  });

  it('a destination moved to another Page gets a new draft there', async () => {
    const { live, calls } = setup(facebook());
    await live.update(target, info, noImage, { draft: true });
    await live.update([{ destinationId: 'd1', pageId: 'p2' }], info, noImage, { draft: true });
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/video-1'))).toBe(true);
    expect(calls.some((c) => c.url === `${GRAPH_API}/p2/live_videos`)).toBe(true);
  });
});
