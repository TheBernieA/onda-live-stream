import { z } from 'zod';
import type { Logger } from '../../engine/logger';
import type { LiveStats } from '../ipcContract';
import { GraphError, graphGet, type Fetch } from './graph';

/**
 * Viewers and reactions on the Page live videos Onda streams to, added up across Pages, read
 * with each Page's token: the live video's `live_views` (watching now) and the reactions on the
 * video behind it (likes, loves… all count). Needs pages_read_engagement, asked for at sign-in.
 */

/** Between readings while live (Facebook's own counter updates about this often). */
export const FACEBOOK_STATS_MS = 15_000;
/** The first reading, a moment after going live. */
const FIRST_MS = 8_000;

export interface FacebookStatsDeps {
  /** The Page live videos being streamed now. */
  videos: () => { videoId: string; pageId: string }[];
  pageToken: (pageId: string) => Promise<string | null>;
  fetch: Fetch;
  post: (s: LiveStats) => void;
  log: Logger;
  schedule?: (fn: () => void, ms: number) => () => void;
}

const LiveSchema = z.object({
  live_views: z.number().int().min(0).optional(),
  video: z.object({ id: z.string().min(1) }).optional(),
});
const ReactionsSchema = z.object({
  summary: z.object({ total_count: z.number().int().min(0) }).optional(),
});

const reading = (state: LiveStats['state']): LiveStats => ({
  platform: 'facebook',
  state,
  viewers: null,
  likes: null,
});

const sum = (values: (number | null)[]): number | null =>
  values.some((v) => v !== null) ? values.reduce<number>((a, v) => a + (v ?? 0), 0) : null;

export class FacebookStats {
  private running = false;
  private run = 0;
  private cancel: (() => void) | null = null;

  constructor(private readonly d: FacebookStatsDeps) {}

  /** Follow while live on Facebook; stop (and clear the readings) otherwise. */
  follow(live: boolean): void {
    if (live === this.running) return;
    this.running = live;
    this.run++;
    this.cancel?.();
    this.cancel = null;
    if (live) this.later(FIRST_MS);
    else this.d.post(reading('off'));
  }

  private later(ms: number): void {
    const run = this.run;
    const schedule =
      this.d.schedule ??
      ((fn: () => void, wait: number) => {
        const t = setTimeout(fn, wait);
        return () => clearTimeout(t);
      });
    this.cancel = schedule(() => void this.tick(run), ms);
  }

  private async tick(run: number): Promise<void> {
    const result = await this.read().catch((err: unknown) => {
      this.d.log.warn('facebook readings failed', {
        reason: err instanceof Error ? err.message : 'unknown',
      });
      return reading(err instanceof GraphError && err.permission ? 'notConnected' : 'error');
    });
    if (run !== this.run) return;
    this.d.post(result);
    this.later(FACEBOOK_STATS_MS);
  }

  /** One reading of every live video (null: one that couldn't be read is left out). */
  async read(): Promise<LiveStats> {
    const videos = this.d.videos();
    if (!videos.length) return reading('noBroadcast');
    const found = await Promise.all(videos.map((v) => this.readVideo(v)));
    const read = found.filter((f) => f !== null);
    if (!read.length) return reading('notConnected');
    const byChannel: NonNullable<LiveStats['byChannel']> = {};
    videos.forEach((v, i) => {
      const f = found[i];
      if (f) byChannel[v.pageId] = f;
    });
    return {
      platform: 'facebook',
      state: 'live',
      viewers: sum(read.map((f) => f.viewers)),
      likes: sum(read.map((f) => f.likes)),
      byChannel,
    };
  }

  private async readVideo(v: {
    videoId: string;
    pageId: string;
  }): Promise<{ viewers: number | null; likes: number | null } | null> {
    const token = await this.d.pageToken(v.pageId);
    if (!token) return null;
    const live = LiveSchema.parse(
      await graphGet(
        this.d.fetch,
        token,
        `/${encodeURIComponent(v.videoId)}?fields=live_views,video`,
      ),
    );
    let likes: number | null = null;
    if (live.video) {
      try {
        const r = ReactionsSchema.parse(
          await graphGet(
            this.d.fetch,
            token,
            `/${encodeURIComponent(live.video.id)}/reactions?summary=total_count&limit=0`,
          ),
        );
        likes = r.summary?.total_count ?? null;
      } catch (err) {
        // The viewers still count; reactions may need a permission that wasn't given.
        this.d.log.warn('facebook reactions not read', {
          code: err instanceof GraphError ? err.code : 0,
        });
      }
    }
    return { viewers: live.live_views ?? null, likes };
  }
}
