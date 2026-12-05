import type { Logger } from '../../engine/logger';
import type { Fetch } from '../accounts/google';
import type { IngestView, KeyChannel, LiveStats } from '../ipcContract';
import { broadcastStats, findLiveBroadcast, ingestView } from './broadcasts';
import { isQuota, YouTubeError, youtubeGet } from './client';

/** Between readings while live (each is one or two cheap API calls). */
const STATS_POLL_MS = 30_000;
/** The first reading, a moment after going live (YouTube needs a few seconds to open it). */
const FIRST_MS = 8_000;

export interface LiveStatsDeps {
  /** Whose channel each streamed YouTube destination's key opens. */
  channels: () => Promise<KeyChannel[]>;
  accessToken: (channelId: string) => Promise<string | null>;
  /** A refused token: forget it so the next call refreshes. */
  dropToken: (channelId: string) => void;
  fetch: Fetch;
  post: (s: LiveStats) => void;
  /** YouTube receives a key's stream but no event uses it (Onda can make one). */
  onUnbound?: (channel: { id: string; name: string }, streamId: string) => void;
  log: Logger;
  schedule?: (fn: () => void, ms: number) => () => void;
}

const reading = (state: LiveStats['state']): LiveStats => ({
  platform: 'youtube',
  state,
  viewers: null,
  likes: null,
});

const sum = (values: (number | null)[]): number | null =>
  values.some((v) => v !== null) ? values.reduce<number>((a, v) => a + (v ?? 0), 0) : null;

/**
 * Viewers and likes for the YouTube broadcasts while Onda streams to YouTube, read on the
 * channel each stream key belongs to (added up when several channels are streamed to). A key
 * from a channel Onda isn't connected to is the usual reason for no readings, and it says so.
 */
export class LiveStatsService {
  private cancel: (() => void) | null = null;
  private running = false;
  /** Each channel's live video, once found. */
  private videos = new Map<string, string>();
  private targets: KeyChannel[] | null = null;
  private run = 0;
  /** YouTube's view as last logged (a line only when it changes). */
  private lastSeen = '';

  constructor(private readonly d: LiveStatsDeps) {}

  /** Follow while live on YouTube; stop (and clear the readings) otherwise. */
  follow(live: boolean): void {
    if (live === this.running) return;
    this.running = live;
    this.run++;
    this.cancel?.();
    this.cancel = null;
    this.videos.clear();
    this.targets = null;
    this.lastSeen = '';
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
    const result = await this.read().catch((err: unknown) => this.failure(err));
    if (run !== this.run) return;
    this.d.post(result);
    this.later(STATS_POLL_MS);
  }

  private async read(): Promise<LiveStats> {
    // Which channels, once per session (a key that couldn't be checked is asked again).
    if (!this.targets || this.targets.some((t) => t.state === 'unknown'))
      this.targets = await this.d.channels();
    const ids = [...new Set(this.targets.flatMap((t) => (t.state === 'channel' ? [t.id] : [])))];
    if (ids.length === 0) {
      if (this.targets.some((t) => t.state === 'other')) return reading('otherChannel');
      if (this.targets.some((t) => t.state === 'unknown')) return reading('error');
      return reading('notConnected');
    }
    const [found, ingest] = await Promise.all([
      Promise.all(ids.map((id) => this.readChannel(id))),
      this.readIngest(),
    ]);
    const live = found.filter((f) => f !== null);
    const byChannel: NonNullable<LiveStats['byChannel']> = {};
    ids.forEach((id, i) => {
      const f = found[i];
      if (f) byChannel[id] = f;
    });
    const result: LiveStats = live.length
      ? {
          platform: 'youtube',
          state: 'live',
          viewers: sum(live.map((f) => f.viewers)),
          likes: sum(live.map((f) => f.likes)),
          byChannel,
        }
      : reading('noBroadcast');
    if (ingest) result.ingest = ingest;
    this.logSeen(result);
    return result;
  }

  /**
   * What YouTube's ingest sees of the first streamed key whose stream is known (one is enough to
   * tell "YouTube isn't getting it" from "it's there"). Null when no key's stream is known or
   * YouTube won't say; the viewers and likes still come.
   */
  private async readIngest(): Promise<IngestView | null> {
    const t = this.targets?.find((x) => x.state === 'channel' && x.streamId);
    if (t?.state !== 'channel' || !t.streamId) return null;
    const token = await this.d.accessToken(t.id);
    if (!token) return null;
    const view = await ingestView(youtubeGet(this.d.fetch, token), t.streamId).catch(() => null);
    if (view?.stream === 'active' && view.broadcast === null)
      this.d.onUnbound?.({ id: t.id, name: t.name }, t.streamId);
    return view;
  }

  /** One line whenever YouTube's view changes: what it sees is what viewers get. */
  private logSeen(r: LiveStats): void {
    const seen = { state: r.state, ...r.ingest };
    const key = JSON.stringify(seen);
    if (key === this.lastSeen) return;
    this.lastSeen = key;
    this.d.log.info('youtube sees', seen);
  }

  private async readChannel(
    channelId: string,
  ): Promise<{ viewers: number | null; likes: number | null } | null> {
    const token = await this.d.accessToken(channelId);
    if (!token) return null;
    const get = youtubeGet(this.d.fetch, token);
    try {
      let videoId = this.videos.get(channelId) ?? null;
      videoId ??= (await findLiveBroadcast(get))?.id ?? null;
      if (!videoId) return null;
      this.videos.set(channelId, videoId);
      const stats = await broadcastStats(get, videoId);
      if (!stats) this.videos.delete(channelId); // gone (ended or deleted): look again next time
      return stats;
    } catch (err) {
      if (err instanceof YouTubeError && err.status === 401) this.d.dropToken(channelId);
      throw err;
    }
  }

  private failure(err: unknown): LiveStats {
    const reason = err instanceof YouTubeError ? err.reason : '';
    const quota = isQuota(reason);
    if (!quota)
      this.d.log.warn('live stats refused', {
        status: err instanceof YouTubeError ? err.status : 0,
        reason: reason || (err instanceof Error ? err.message : String(err)),
      });
    return reading(quota ? 'quota' : 'error');
  }
}
