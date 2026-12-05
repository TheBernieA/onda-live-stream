import { z } from 'zod';
import type { IngestView } from '../ipcContract';
import { YOUTUBE_API, type YouTubeGet } from './client';

/** A broadcast that's finished: never reused, never "the key's event". */
export const isFinished = (lifeCycleStatus: string | undefined): boolean =>
  lifeCycleStatus === 'complete' || lifeCycleStatus === 'revoked';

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
  nextPageToken: z.string().optional(),
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z
          .object({ title: z.string().optional(), publishedAt: z.string().optional() })
          .optional(),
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
  /** When it was made (ms), if YouTube says. */
  created?: number;
}

/** Pages of keys read at most (50 each): channels that tools stream to collect hundreds. */
const STREAM_PAGES = 4;

/**
 * The connected channel's reusable stream keys (main only: they're keys). One-off keys tied to
 * a single scheduled event are left out: they stop working after it.
 */
export async function channelStreams(get: YouTubeGet): Promise<ChannelStream[]> {
  const items: NonNullable<z.infer<typeof StreamsSchema>['items']> = [];
  let page: string | undefined;
  // No `status` part: asked for it, YouTube answered 500 backendError on every read of a
  // channel with 50+ keys (measured on Windows); without it the same channel read fine.
  for (let i = 0; i < STREAM_PAGES; i++) {
    let got: z.infer<typeof StreamsSchema>;
    try {
      got = StreamsSchema.parse(
        await get(
          `${YOUTUBE_API}/liveStreams?part=id,snippet,cdn,contentDetails&mine=true&maxResults=50` +
            (page ? `&pageToken=${encodeURIComponent(page)}` : ''),
        ),
      );
    } catch (err) {
      if (i === 0) throw err;
      break; // a later page failing keeps what the first ones gave
    }
    items.push(...(got.items ?? []));
    page = got.nextPageToken;
    if (!page) break;
  }
  return items.flatMap((s) => {
    const key = s.cdn?.ingestionInfo?.streamName;
    if (!key || s.contentDetails?.isReusable === false) return [];
    const created = s.snippet?.publishedAt ? Date.parse(s.snippet.publishedAt) : NaN;
    return [
      {
        id: s.id,
        title: s.snippet?.title?.trim() || 'Stream key',
        key,
        ...(Number.isFinite(created) ? { created } : {}),
      },
    ];
  });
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
    (x) => !isFinished(x.status?.lifeCycleStatus),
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
