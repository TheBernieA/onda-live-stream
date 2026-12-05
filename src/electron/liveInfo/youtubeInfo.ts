import { z } from 'zod';
import type { Fetch } from '../accounts/google';
import { findLiveBroadcast, findUpcomingBroadcast } from '../youtube/broadcasts';
import {
  YOUTUBE_API,
  YOUTUBE_UPLOAD_API,
  YouTubeError,
  youtubeGet,
  youtubeSend,
  youtubeUpload,
} from '../youtube/client';

/**
 * Putting the stream's information on its YouTube broadcast: a broadcast is one video, so its
 * title and description are the video's (videos.update, 50 quota units) and so is its thumbnail
 * (thumbnails.set). Pure apart from the injected fetch.
 */

/** YouTube's limits: titles 1–100 characters, descriptions up to 5000; no angle brackets. */
export const YOUTUBE_TITLE_MAX = 100;
export const YOUTUBE_DESCRIPTION_MAX = 5000;

/** Text as YouTube takes it: no < or > (it refuses them), within its length. */
export function forYouTube(text: string, max: number): string {
  // By code points, as YouTube counts.
  return Array.from(text.replace(/[<>]/g, '')).slice(0, max).join('').trim();
}

/**
 * The broadcast this stream is: the one on air if there is one, else the next upcoming one (a
 * scheduled stream about to start). Null when there's neither.
 */
export async function findBroadcast(fetchFn: Fetch, token: string): Promise<string | null> {
  const get = youtubeGet(fetchFn, token);
  return ((await findLiveBroadcast(get)) ?? (await findUpcomingBroadcast(get)))?.id ?? null;
}

const VideoSnippetSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          categoryId: z.string().optional(),
          title: z.string().optional(),
          tags: z.array(z.string()).optional(),
          defaultLanguage: z.string().optional(),
          defaultAudioLanguage: z.string().optional(),
        }),
      }),
    )
    .optional(),
});

/**
 * Set the video's title and description, keeping what else it has that can be set (category,
 * tags, languages). Only those go back: the read-only parts of a snippet (channel, thumbnails,
 * localized text, publish time…) can make YouTube refuse it (invalidVideoMetadata). An empty
 * title keeps the one it has (YouTube needs one).
 */
export async function updateVideo(
  fetchFn: Fetch,
  token: string,
  videoId: string,
  info: { title: string; description: string },
): Promise<void> {
  const got = await youtubeGet(
    fetchFn,
    token,
  )(`${YOUTUBE_API}/videos?part=snippet&id=${encodeURIComponent(videoId)}`);
  const current = VideoSnippetSchema.parse(got).items?.[0]?.snippet;
  if (!current) throw new YouTubeError(404, 'videoNotFound');
  await youtubeSend(fetchFn, token)(`${YOUTUBE_API}/videos?part=snippet`, 'PUT', {
    id: videoId,
    snippet: {
      // videos.update needs a category; '22' (People & Blogs) is YouTube's own default.
      categoryId: current.categoryId ?? '22',
      title: forYouTube(info.title, YOUTUBE_TITLE_MAX) || current.title,
      description: forYouTube(info.description, YOUTUBE_DESCRIPTION_MAX),
      ...(current.tags?.length && { tags: current.tags }),
      ...(current.defaultLanguage && { defaultLanguage: current.defaultLanguage }),
      ...(current.defaultAudioLanguage && {
        defaultAudioLanguage: current.defaultAudioLanguage,
      }),
    },
  });
}

/** Set the video's thumbnail (JPEG or PNG, at most 2 MB). */
export async function setThumbnail(
  fetchFn: Fetch,
  token: string,
  videoId: string,
  image: { bytes: Buffer; mime: 'image/jpeg' | 'image/png' },
): Promise<void> {
  await youtubeUpload(
    fetchFn,
    token,
    `${YOUTUBE_UPLOAD_API}/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
    new Uint8Array(image.bytes),
    image.mime,
  );
}
