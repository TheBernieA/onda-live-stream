import { z } from 'zod';

/**
 * Finding the account's live broadcast and reading it (YouTube Data API). Shared by chat, stream
 * info and live stats. Each takes `get`: one authorised GET that returns the JSON body or throws.
 */

/**
 * Talking to the YouTube Data API: its addresses, an authorised GET / write / upload that
 * return the JSON body or throw a YouTubeError with Google's reason, and those reasons in words.
 * Every YouTube module uses these (main only: tokens never leave it).
 */

export const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';

export const YOUTUBE_UPLOAD_API = 'https://www.googleapis.com/upload/youtube/v3';

export type YouTubeGet = (url: string) => Promise<unknown>;
export type YouTubeSend = (url: string, method: 'POST' | 'PUT', body?: unknown) => Promise<unknown>;

/** Google's reasons for "the day's allowance is used up" (both are seen). */
export const isQuota = (reason: string): boolean =>
  reason === 'quotaExceeded' || reason === 'dailyLimitExceeded';

/**
 * Why a YouTube call failed, in words for the creator. `part`: what was being done, for the
 * refusals that mean something specific there (a thumbnail before verification; an event on a
 * channel without live streaming).
 */
export function youtubeFailure(err: unknown, part: 'details' | 'thumbnail' | 'event'): string {
  if (!(err instanceof YouTubeError)) return 'YouTube couldn’t be reached. Try again.';
  if (isQuota(err.reason)) return 'YouTube’s daily allowance for Onda is used up.';
  if (part === 'thumbnail' && err.status === 403)
    return 'YouTube takes custom thumbnails once the channel is verified (youtube.com/verify).';
  if (
    part === 'event' &&
    (err.reason === 'liveStreamingNotEnabled' || err.reason === 'livePermissionBlocked')
  )
    return 'Live streaming isn’t enabled on this channel yet (YouTube Studio › Go live enables it; it can take a day).';
  if (err.status === 401 || err.status === 403)
    return 'YouTube refused. Disconnect and connect your account again.';
  return `YouTube didn’t take it (${err.reason || err.status}).`;
}

/**
 * A refused YouTube call: its HTTP status, Google's reason ("quotaExceeded", …) and, for the log,
 * Google's own explanation (`said`, cut short; it never quotes the token).
 */
export class YouTubeError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
    readonly said = '',
  ) {
    super(`YouTube ${status} ${reason}${said ? `: ${said}` : ''}`);
  }
}

/** How much of Google's explanation goes in the log. */
const SAID_MAX = 300;

/** Google's error reason ("quotaExceeded", "liveChatEnded", …) from an error body. */
export function reasonFrom(body: unknown): string {
  const parsed = z
    .object({ error: z.object({ errors: z.array(z.object({ reason: z.string() })).optional() }) })
    .safeParse(body);
  return parsed.success ? (parsed.data.error.errors?.[0]?.reason ?? '') : '';
}

/** Google's error reason from a refused response. */
export async function reasonOf(res: Response): Promise<string> {
  return reasonFrom(await res.json().catch(() => ({})));
}

/** A refused response as a YouTubeError, with Google's reason and explanation. */
export async function refusal(res: Response): Promise<YouTubeError> {
  const body: unknown = await res.json().catch(() => ({}));
  const said = z.object({ error: z.object({ message: z.string() }) }).safeParse(body);
  return new YouTubeError(
    res.status,
    reasonFrom(body),
    said.success ? said.data.error.message.slice(0, SAID_MAX) : '',
  );
}

/** An authorised GET with this token: the JSON body, or a YouTubeError. */
export function youtubeGet(
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>,
  token: string,
): YouTubeGet {
  return async (url) => {
    const res = await fetchFn(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw await refusal(res);
    return (await res.json()) as unknown;
  };
}

/** An authorised write (POST or PUT, a JSON body or none) with this token: the JSON answer. */
export function youtubeSend(
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>,
  token: string,
): YouTubeSend {
  return async (url, method, body) => {
    const res = await fetchFn(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!res.ok) throw await refusal(res);
    return (await res.json().catch(() => ({}))) as unknown;
  };
}

/** An authorised upload of a file's bytes (a thumbnail) with this token. */
export async function youtubeUpload(
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>,
  token: string,
  url: string,
  bytes: Uint8Array,
  mime: string,
): Promise<void> {
  const res = await fetchFn(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': mime },
    body: bytes,
  });
  if (!res.ok) throw await refusal(res);
}
