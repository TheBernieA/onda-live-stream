import type { Logger } from '../../engine/logger';
import type { Fetch } from '../accounts/google';
import type { LiveStats } from '../ipcContract';
import {
  broadcastStats,
  findLiveBroadcast,
  keyOnChannel,
  YouTubeError,
  youtubeGet,
} from './broadcasts';

/** Between readings while live (each is one or two cheap API calls). */
export const STATS_POLL_MS = 30_000;
/** The first reading, a moment after going live (YouTube needs a few seconds to open it). */
const FIRST_MS = 8_000;

export interface LiveStatsDeps {
  accessToken: () => Promise<string | null>;
  /** A refused token: forget it so the next call refreshes. */
  dropToken: () => void;
  fetch: Fetch;
  /** The saved stream keys of the YouTube channels being streamed to (main only). */
  keys: () => Promise<string[]>;
  post: (s: LiveStats) => void;
  log: Logger;
  schedule?: (fn: () => void, ms: number) => () => void;
}

/**
 * Viewers and likes for the YouTube broadcast while Onda streams to YouTube. If the connected
 * account has no live broadcast, it checks once whether the stream key belongs to that channel
 * (a key from another channel, e.g. a Brand Account, is the usual reason) and says so.
 */
export class LiveStatsService {
  private cancel: (() => void) | null = null;
  private running = false;
  private videoId: string | null = null;
  private keyChecked: boolean | null = null;
  private run = 0;

  constructor(private readonly d: LiveStatsDeps) {}

  /** Follow while live on YouTube; stop (and clear the readings) otherwise. */
  follow(live: boolean): void {
    if (live === this.running) return;
    this.running = live;
    this.run++;
    this.cancel?.();
    this.cancel = null;
    this.videoId = null;
    this.keyChecked = null;
    if (live) this.later(FIRST_MS);
    else this.d.post({ platform: 'youtube', state: 'off', viewers: null, likes: null });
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
    const reading = await this.read().catch((err: unknown) => this.failure(err));
    if (run !== this.run) return;
    this.d.post(reading);
    this.later(STATS_POLL_MS);
  }

  private async read(): Promise<LiveStats> {
    const token = await this.d.accessToken();
    if (!token) return { platform: 'youtube', state: 'notConnected', viewers: null, likes: null };
    const get = youtubeGet(this.d.fetch, token);
    this.videoId ??= (await findLiveBroadcast(get))?.id ?? null;
    if (!this.videoId) {
      this.keyChecked ??= await this.keyMatches(get);
      return {
        platform: 'youtube',
        state: this.keyChecked === false ? 'otherChannel' : 'noBroadcast',
        viewers: null,
        likes: null,
      };
    }
    const stats = await broadcastStats(get, this.videoId);
    if (!stats) {
      this.videoId = null; // gone (ended or deleted): look again next time
      return { platform: 'youtube', state: 'noBroadcast', viewers: null, likes: null };
    }
    return { platform: 'youtube', state: 'live', ...stats };
  }

  /** False only when none of the keys streamed to is on the connected channel. */
  private async keyMatches(get: ReturnType<typeof youtubeGet>): Promise<boolean | null> {
    const keys = await this.d.keys();
    if (keys.length === 0) return null;
    for (const key of keys) if (await keyOnChannel(get, key)) return true;
    return false;
  }

  private failure(err: unknown): LiveStats {
    const reason = err instanceof YouTubeError ? err.reason : '';
    if (err instanceof YouTubeError && err.status === 401) this.d.dropToken();
    const quota = reason === 'quotaExceeded' || reason === 'dailyLimitExceeded';
    if (!quota)
      this.d.log.warn('live stats refused', {
        status: err instanceof YouTubeError ? err.status : 0,
        reason,
      });
    return { platform: 'youtube', state: quota ? 'quota' : 'error', viewers: null, likes: null };
  }
}
