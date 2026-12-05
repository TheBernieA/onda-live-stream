import { setTimeout as sleep } from 'node:timers/promises';
import type { Logger } from '../../engine/logger';
import type { Fetch } from '../accounts/google';
import type { KeyChannel, LiveInfo, LiveInfoResult } from '../ipcContract';
import { youtubeFailure } from '../youtube/client';
import { findBroadcast, setThumbnail, updateVideo } from './youtubeInfo';

/** Waits between looks for the broadcast YouTube opens once the stream arrives. */
const BROADCAST_WAITS_MS = [5000, 10_000, 15_000, 30_000];

export interface LiveInfoDeps {
  /** Whose channel each of these destinations' keys opens. */
  channels: (destinationIds: string[]) => Promise<KeyChannel[]>;
  accessToken: (channelId: string) => Promise<string | null>;
  fetch: Fetch;
  /** The thumbnail ready for upload (JPEG/PNG within the platforms' size), or null. */
  thumbnail: (
    mediaId: string,
  ) => Promise<{ bytes: Buffer; mime: 'image/jpeg' | 'image/png' } | null>;
  log: Logger;
  wait?: (ms: number) => Promise<void>;
}

/**
 * Puts the stream's title, description and thumbnail on the channels being streamed to, so
 * they're set once in Onda. YouTube: on the channel each destination's key belongs to, its live
 * (or next scheduled) broadcast's video; never on a channel the key isn't from. Twitch, Facebook
 * and Kick follow with their sign-ins. One apply at a time.
 */
export class LiveInfoService {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly d: LiveInfoDeps) {}

  /**
   * `destinations`: the YouTube destinations taking the info. `waitForBroadcast`: just went
   * live, so give YouTube a moment to open the broadcast.
   */
  apply(
    info: LiveInfo,
    o: { destinations: string[]; waitForBroadcast?: boolean },
  ): Promise<LiveInfoResult[]> {
    const run = this.queue.catch(() => undefined).then(() => this.applyNow(info, o));
    this.queue = run;
    return run;
  }

  private async applyNow(
    info: LiveInfo,
    o: { destinations: string[]; waitForBroadcast?: boolean },
  ): Promise<LiveInfoResult[]> {
    const platform = 'youtube' as const;
    const found = await this.d.channels(o.destinations).catch(() => []);
    const ids = [...new Set(found.flatMap((c) => (c.state === 'channel' ? [c.id] : [])))];
    if (ids.length === 0) {
      const reason = found.some((c) => c.state === 'other')
        ? 'The stream key is from a channel Onda isn’t connected to. Connect that channel.'
        : found.some((c) => c.state === 'unknown')
          ? 'YouTube couldn’t be reached to check the channel. Try again.'
          : undefined;
      return [{ platform, state: 'notConnected', applied: [], ...(reason ? { reason } : {}) }];
    }
    const results: LiveInfoResult[] = [];
    for (const id of ids)
      results.push({
        ...(await this.youtube(id, info, o.waitForBroadcast ?? false)),
        channelId: id,
      });
    return results;
  }

  private async youtube(channelId: string, info: LiveInfo, wait: boolean): Promise<LiveInfoResult> {
    const platform = 'youtube' as const;
    const token = await this.d.accessToken(channelId).catch(() => null);
    if (!token) return { platform, state: 'notConnected', applied: [] };

    let videoId: string | null;
    try {
      videoId = await findBroadcast(this.d.fetch, token);
      for (const ms of wait ? BROADCAST_WAITS_MS : []) {
        if (videoId) break;
        await (this.d.wait ?? sleep)(ms);
        videoId = await findBroadcast(this.d.fetch, token);
      }
    } catch (err) {
      this.d.log.warn('stream info not applied', { platform, error: errorText(err) });
      return { platform, state: 'failed', applied: [], reason: youtubeFailure(err, 'details') };
    }
    if (!videoId) {
      return {
        platform,
        state: 'noBroadcast',
        applied: [],
        reason:
          'No live or scheduled stream on your channel yet. Onda applies it when you go live.',
      };
    }

    const applied: LiveInfoResult['applied'] = [];
    const problems: string[] = [];
    try {
      await updateVideo(this.d.fetch, token, videoId, info);
      if (info.title.trim()) applied.push('title');
      applied.push('description');
    } catch (err) {
      this.d.log.warn('stream info: details refused', { platform, error: errorText(err) });
      problems.push(youtubeFailure(err, 'details'));
    }
    if (info.thumbnailId) {
      try {
        const image = await this.d.thumbnail(info.thumbnailId);
        if (!image) problems.push('The thumbnail picture couldn’t be read.');
        else {
          await setThumbnail(this.d.fetch, token, videoId, image);
          applied.push('thumbnail');
        }
      } catch (err) {
        this.d.log.warn('stream info: thumbnail refused', { platform, error: errorText(err) });
        problems.push(youtubeFailure(err, 'thumbnail'));
      }
    }
    if (problems.length) this.d.log.warn('stream info partly applied', { platform, problems });
    return {
      platform,
      state: problems.length === 0 ? 'applied' : applied.length ? 'partly' : 'failed',
      applied,
      ...(problems.length ? { reason: problems.join(' ') } : {}),
    };
  }
}

/** An error for the log (YouTube's own explanation included). */
function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
