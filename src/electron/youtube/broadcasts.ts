import { z } from 'zod';
import type { IngestView } from '../ipcContract';

/**
 * Finding the account's live broadcast and reading it (YouTube Data API). Shared by chat, stream
 * info and live stats. Each takes `get`: one authorised GET that returns the JSON body or throws.
 */

export const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3';

export type YouTubeGet = (url: string) => Promise<unknown>;

/** A broadcast YouTube counts as on air. */
const ON_AIR = new Set(['live', 'liveStarting']);

const ListSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z
          .object({
            liveChatId: z.string().optional(),
            scheduledStartTime: z.string().optional(),
          })
          .optional(),
        status: z.object({ lifeCycleStatus: z.string().optional() }).optional(),
      }),
    )
    .optional(),
});
type Item = NonNullable<z.infer<typeof ListSchema>['items']>[number];

export interface Broadcast {
  /** The broadcast's id, which is also its video's id. */
  id: string;
  liveChatId: string | null;
}

const toBroadcast = (b: Item): Broadcast => ({
  id: b.id,
  liveChatId: b.snippet?.liveChatId ?? null,
});

/**
 * The account's broadcast that's on air now. The "active" list first; a channel's default
 * ("Stream now") broadcast doesn't always show there, so then the channel's own recent
 * broadcasts, for one YouTube says is live. Null: nothing is on air for this account.
 */
export async function findLiveBroadcast(get: YouTubeGet): Promise<Broadcast | null> {
  const active =
    ListSchema.parse(
      await get(
        `${YOUTUBE_API}/liveBroadcasts?part=id,snippet,status&broadcastStatus=active&broadcastType=all&maxResults=10`,
      ),
    ).items ?? [];
  const fromActive = active.find((b) => b.snippet?.liveChatId) ?? active[0];
  if (fromActive) return toBroadcast(fromActive);
  const mine =
    ListSchema.parse(
      await get(
        `${YOUTUBE_API}/liveBroadcasts?part=id,snippet,status&mine=true&broadcastType=all&maxResults=25`,
      ),
    ).items ?? [];
  const onAir = mine.find((b) => ON_AIR.has(b.status?.lifeCycleStatus ?? ''));
  return onAir ? toBroadcast(onAir) : null;
}

/** The soonest scheduled broadcast (a stream about to start), or null. */
export async function findUpcomingBroadcast(get: YouTubeGet): Promise<Broadcast | null> {
  const upcoming =
    ListSchema.parse(
      await get(
        `${YOUTUBE_API}/liveBroadcasts?part=id,snippet,status&broadcastStatus=upcoming&broadcastType=all&maxResults=10`,
      ),
    ).items ?? [];
  upcoming.sort((a, b) =>
    (a.snippet?.scheduledStartTime ?? '').localeCompare(b.snippet?.scheduledStartTime ?? ''),
  );
  return upcoming[0] ? toBroadcast(upcoming[0]) : null;
}

const StatsSchema = z.object({
  items: z
    .array(
      z.object({
        statistics: z.object({ likeCount: z.string().optional() }).optional(),
        liveStreamingDetails: z.object({ concurrentViewers: z.string().optional() }).optional(),
      }),
    )
    .optional(),
});

const count = (v: string | undefined): number | null => {
  const n = v === undefined ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Watching now and likes (null where YouTube doesn't say, e.g. likes hidden). */
export async function broadcastStats(
  get: YouTubeGet,
  videoId: string,
): Promise<{ viewers: number | null; likes: number | null } | null> {
  const item = StatsSchema.parse(
    await get(
      `${YOUTUBE_API}/videos?part=statistics,liveStreamingDetails&id=${encodeURIComponent(videoId)}`,
    ),
  ).items?.[0];
  if (!item) return null;
  return {
    viewers: count(item.liveStreamingDetails?.concurrentViewers),
    likes: count(item.statistics?.likeCount),
  };
}

const StreamsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({ title: z.string().optional() }).optional(),
        cdn: z
          .object({ ingestionInfo: z.object({ streamName: z.string().optional() }).optional() })
          .optional(),
        contentDetails: z.object({ isReusable: z.boolean().optional() }).optional(),
      }),
    )
    .optional(),
});

/** One of a channel's stream keys ("streams" in the API; the stream name is the key). */
export interface ChannelStream {
  id: string;
  title: string;
  key: string;
}

/**
 * The connected channel's reusable stream keys (main only: they're keys). One-off keys tied to
 * a single scheduled event are left out: they stop working after it.
 */
export async function channelStreams(get: YouTubeGet): Promise<ChannelStream[]> {
  const items =
    StreamsSchema.parse(
      await get(
        `${YOUTUBE_API}/liveStreams?part=id,snippet,cdn,contentDetails&mine=true&maxResults=50`,
      ),
    ).items ?? [];
  return items.flatMap((s) => {
    const key = s.cdn?.ingestionInfo?.streamName;
    if (!key || s.contentDetails?.isReusable === false) return [];
    return [{ id: s.id, title: s.snippet?.title?.trim() || 'Stream key', key }];
  });
}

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

/** A refused YouTube call: its HTTP status and Google's reason ("quotaExceeded", …). */
export class YouTubeError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`YouTube ${status} ${reason}`);
  }
}

/** Google's error reason from a refused response. */
export async function reasonOf(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { errors?: { reason?: string }[] } };
    return body.error?.errors?.[0]?.reason ?? '';
  } catch {
    return '';
  }
}

/** An authorised GET with this token: the JSON body, or a YouTubeError. */
export function youtubeGet(
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>,
  token: string,
): YouTubeGet {
  return async (url) => {
    const res = await fetchFn(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new YouTubeError(res.status, await reasonOf(res));
    return (await res.json()) as unknown;
  };
}

const IngestSchema = z.object({
  items: z
    .array(
      z.object({
        status: z
          .object({
            streamStatus: z.string().optional(),
            healthStatus: z
              .object({
                status: z.string().optional(),
                configurationIssues: z
                  .array(
                    z.object({
                      type: z.string().optional(),
                      severity: z.string().optional(),
                      reason: z.string().optional(),
                    }),
                  )
                  .optional(),
              })
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

const BoundSchema = z.object({
  items: z
    .array(
      z.object({
        status: z
          .object({
            lifeCycleStatus: z.string().optional(),
            privacyStatus: z.string().optional(),
          })
          .optional(),
        contentDetails: z
          .object({
            boundStreamId: z.string().optional(),
            enableAutoStart: z.boolean().optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

/**
 * YouTube's view of one stream key (by its stream id, never the key): whether its ingest is
 * receiving, how healthy it finds the stream, and the state of the broadcast that key feeds.
 * Onda's own "on air" only means ffmpeg is sending; this is what reaches viewers.
 */
export async function ingestView(get: YouTubeGet, streamId: string): Promise<IngestView> {
  const [streams, broadcasts] = await Promise.all([
    get(`${YOUTUBE_API}/liveStreams?part=status&id=${encodeURIComponent(streamId)}`),
    get(
      `${YOUTUBE_API}/liveBroadcasts?part=status,contentDetails&mine=true&broadcastType=all&maxResults=10`,
    ),
  ]);
  const s = IngestSchema.parse(streams).items?.[0]?.status;
  const open = (BoundSchema.parse(broadcasts).items ?? []).filter(
    (x) => x.status?.lifeCycleStatus !== 'complete' && x.status?.lifeCycleStatus !== 'revoked',
  );
  const b = open.find((x) => x.contentDetails?.boundStreamId === streamId);
  return {
    stream: s?.streamStatus ?? null,
    health: s?.healthStatus?.status ?? null,
    issues: (s?.healthStatus?.configurationIssues ?? [])
      .filter((i) => i.severity === 'error' || i.severity === 'warning')
      .map((i) => i.type ?? i.reason ?? 'issue'),
    broadcast: b?.status?.lifeCycleStatus ?? null,
    privacy: b?.status?.privacyStatus ?? null,
    autoStart: b?.contentDetails?.enableAutoStart ?? null,
    others: open
      .filter((x) => x.contentDetails?.boundStreamId !== streamId)
      .map(
        (x) =>
          `${x.status?.lifeCycleStatus ?? '?'} (${x.contentDetails?.boundStreamId ? 'another key' : 'no key'})`,
      ),
  };
}
