import { z } from 'zod';
import type { Fetch } from '../accounts/google';

/**
 * Putting the stream's information on its YouTube broadcast: a broadcast is one video, so its
 * title and description are the video's (videos.update, 50 quota units) and so is its thumbnail
 * (thumbnails.set). Pure apart from the injected fetch.
 */

const API = 'https://www.googleapis.com/youtube/v3';

/** YouTube's limits: titles 1–100 characters, descriptions up to 5000; no angle brackets. */
export const YOUTUBE_TITLE_MAX = 100;
export const YOUTUBE_DESCRIPTION_MAX = 5000;

/** Text as YouTube takes it: no < or > (it refuses them), within its length. */
export function forYouTube(text: string, max: number): string {
  // By code points, as YouTube counts.
  return Array.from(text.replace(/[<>]/g, '')).slice(0, max).join('').trim();
}

const BroadcastsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        status: z.object({ lifeCycleStatus: z.string().optional() }).optional(),
        snippet: z.object({ scheduledStartTime: z.string().optional() }).optional(),
      }),
    )
    .optional(),
});

/**
 * The broadcast this stream is: the live one if there is one, else the next upcoming one (a
 * scheduled stream about to start). Null when there's neither.
 */
export async function findBroadcast(fetchFn: Fetch, token: string): Promise<string | null> {
  const get = async (status: 'active' | 'upcoming'): Promise<z.infer<typeof BroadcastsSchema>> => {
    const res = await fetchFn(
      `${API}/liveBroadcasts?part=id,snippet,status&broadcastStatus=${status}&broadcastType=all&maxResults=10`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) throw new YouTubeError(res.status, await reasonOf(res));
    return BroadcastsSchema.parse(await res.json());
  };
  const active = (await get('active')).items?.[0];
  if (active) return active.id;
  const upcoming = (await get('upcoming')).items ?? [];
  // The soonest scheduled one.
  upcoming.sort((a, b) =>
    (a.snippet?.scheduledStartTime ?? '').localeCompare(b.snippet?.scheduledStartTime ?? ''),
  );
  return upcoming[0]?.id ?? null;
}

const VideoSnippetSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.looseObject({ categoryId: z.string().optional(), title: z.string().optional() }),
      }),
    )
    .optional(),
});

/**
 * Set the video's title and description, keeping the rest of its snippet (category, tags…). An
 * empty title keeps the one it has (YouTube needs one).
 */
export async function updateVideo(
  fetchFn: Fetch,
  token: string,
  videoId: string,
  info: { title: string; description: string },
): Promise<void> {
  const auth = { Authorization: `Bearer ${token}` };
  const got = await fetchFn(`${API}/videos?part=snippet&id=${encodeURIComponent(videoId)}`, {
    headers: auth,
  });
  if (!got.ok) throw new YouTubeError(got.status, await reasonOf(got));
  const current = VideoSnippetSchema.parse(await got.json()).items?.[0]?.snippet;
  if (!current) throw new YouTubeError(404, 'videoNotFound');
  const res = await fetchFn(`${API}/videos?part=snippet`, {
    method: 'PUT',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: videoId,
      snippet: {
        ...current,
        // videos.update needs a category; '22' (People & Blogs) is YouTube's own default.
        categoryId: current.categoryId ?? '22',
        title: forYouTube(info.title, YOUTUBE_TITLE_MAX) || current.title,
        description: forYouTube(info.description, YOUTUBE_DESCRIPTION_MAX),
      },
    }),
  });
  if (!res.ok) throw new YouTubeError(res.status, await reasonOf(res));
}

/** Set the video's thumbnail (JPEG or PNG, at most 2 MB). */
export async function setThumbnail(
  fetchFn: Fetch,
  token: string,
  videoId: string,
  image: { bytes: Buffer; mime: 'image/jpeg' | 'image/png' },
): Promise<void> {
  const res = await fetchFn(
    `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': image.mime },
      body: new Uint8Array(image.bytes),
    },
  );
  if (!res.ok) throw new YouTubeError(res.status, await reasonOf(res));
}

export class YouTubeError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`YouTube ${status} ${reason}`);
  }
}

async function reasonOf(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { errors?: { reason?: string }[] } };
    return body.error?.errors?.[0]?.reason ?? '';
  } catch {
    return '';
  }
}
