import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import { LiveInfoService } from './liveInfo';
import { forYouTube } from './youtubeInfo';

const quiet: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  child: () => quiet,
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const err = (status: number, reason: string): Response =>
  json({ error: { errors: [{ reason }] } }, status);

/** A YouTube with an active and/or upcoming broadcast; records what was sent. */
function youtube(o: {
  active?: string[];
  upcoming?: { id: string; at: string }[];
  thumbnail?: () => Response;
  appearsAfter?: number;
}) {
  const sent: { method: string; url: string; body?: unknown }[] = [];
  let looks = 0;
  const fetchFn = ((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    sent.push({
      method,
      url,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    if (url.includes('/liveBroadcasts')) {
      if (url.includes('broadcastStatus=active')) looks++;
      const ready = looks > (o.appearsAfter ?? 0);
      if (url.includes('broadcastStatus=active'))
        return Promise.resolve(
          json({ items: ready ? (o.active ?? []).map((id) => ({ id })) : [] }),
        );
      return Promise.resolve(
        json({
          items: (o.upcoming ?? []).map((u) => ({
            id: u.id,
            snippet: { scheduledStartTime: u.at },
          })),
        }),
      );
    }
    if (url.includes('/videos?part=snippet&id='))
      return Promise.resolve(
        json({
          items: [
            {
              id: 'v',
              snippet: {
                title: 'Old',
                categoryId: '20',
                tags: ['a'],
                channelId: 'UC1',
                publishedAt: '2026-12-05T00:00:00Z',
                localized: { title: 'Old', description: '' },
                liveBroadcastContent: 'upcoming',
              },
            },
          ],
        }),
      );
    if (method === 'PUT') return Promise.resolve(json({}));
    if (url.includes('/thumbnails/set')) return Promise.resolve(o.thumbnail?.() ?? json({}));
    return Promise.reject(new Error(`unexpected ${url}`));
  }) as unknown as typeof fetch;
  return { fetchFn, sent };
}

function service(yt: ReturnType<typeof youtube>, connected = true) {
  const waits: number[] = [];
  return {
    waits,
    svc: new LiveInfoService({
      channels: () =>
        Promise.resolve([
          connected
            ? { state: 'channel', platform: 'youtube', id: 'UC1', name: 'Ch' }
            : { state: 'other' },
        ] as const),
      accessToken: () => Promise.resolve('at'),
      fetch: yt.fetchFn,
      thumbnail: () => Promise.resolve({ bytes: Buffer.from([1, 2, 3]), mime: 'image/jpeg' }),
      log: quiet,
      wait: (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
    }),
  };
}

const info = { title: 'My show <live>', description: 'About it', thumbnailId: 'img' };
/** The destinations taking the info. */
const D = { destinations: ['yt-1'] };

describe('LiveInfoService (YouTube)', () => {
  it('updates the live broadcast’s title, description and thumbnail, keeping its category', async () => {
    const yt = youtube({ active: ['live1'] });
    const [r] = await service(yt).svc.apply(info, D);
    expect(r).toMatchObject({ platform: 'youtube', state: 'applied' });
    expect(r?.applied).toEqual(['title', 'description', 'thumbnail']);
    const put = yt.sent.find((s) => s.method === 'PUT')?.body as {
      id: string;
      snippet: Record<string, unknown>;
    };
    expect(put.id).toBe('live1');
    expect(put.snippet).toMatchObject({
      title: 'My show live',
      description: 'About it',
      categoryId: '20',
      tags: ['a'],
    });
    // Only what can be set goes back: read-only parts can make YouTube refuse the update.
    expect(Object.keys(put.snippet).sort()).toEqual(['categoryId', 'description', 'tags', 'title']);
    expect(yt.sent.some((s) => s.url.includes('thumbnails/set?videoId=live1'))).toBe(true);
  });

  it('uses the soonest scheduled broadcast when none is live', async () => {
    const yt = youtube({
      upcoming: [
        { id: 'later', at: '2026-12-01T10:00:00Z' },
        { id: 'sooner', at: '2026-11-25T10:00:00Z' },
      ],
    });
    await service(yt).svc.apply(info, D);
    expect((yt.sent.find((s) => s.method === 'PUT')?.body as { id: string }).id).toBe('sooner');
  });

  it('just went live: waits for YouTube to open the broadcast', async () => {
    const yt = youtube({ active: ['live1'], appearsAfter: 2 });
    const t = service(yt);
    const [r] = await t.svc.apply(info, { ...D, waitForBroadcast: true });
    expect(r?.state).toBe('applied');
    expect(t.waits.length).toBe(2);
  });

  it('says so when there is nothing to update, or no account', async () => {
    expect((await service(youtube({})).svc.apply(info, D))[0]?.state).toBe('noBroadcast');
    expect((await service(youtube({}), false).svc.apply(info, D))[0]?.state).toBe('notConnected');
  });

  it('an empty title keeps the broadcast’s own', async () => {
    const yt = youtube({ active: ['live1'] });
    const [r] = await service(yt).svc.apply({ ...info, title: '  ', thumbnailId: null }, D);
    const put = yt.sent.find((s) => s.method === 'PUT')?.body as { snippet: { title: string } };
    expect(put.snippet.title).toBe('Old');
    expect(r?.applied).toEqual(['description']);
  });

  it('a refused thumbnail (unverified channel) still applies the rest', async () => {
    const yt = youtube({ active: ['live1'], thumbnail: () => err(403, 'forbidden') });
    const [r] = await service(yt).svc.apply(info, D);
    expect(r?.state).toBe('partly');
    expect(r?.applied).toEqual(['title', 'description']);
    expect(r?.reason).toMatch(/verified/);
  });
});

describe('forYouTube', () => {
  it('drops angle brackets and keeps within the limit, by characters', () => {
    expect(forYouTube('a <b> c', 100)).toBe('a b c');
    expect(forYouTube('😀'.repeat(5), 3)).toBe('😀😀😀');
  });
});
