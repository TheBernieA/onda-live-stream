import type { Logger } from '../../engine/logger';
import type { Fetch } from '../accounts/google';
import type { KeyChannel, LiveInfo, LiveInfoResult } from '../ipcContract';
import { isQuota } from '../youtube/broadcasts';
import { findBroadcast, setThumbnail, updateVideo, YouTubeError } from './youtubeInfo';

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

/** Why YouTube said no, in words. */
function youTubeReason(err: unknown, part: 'details' | 'thumbnail'): string {
  if (!(err instanceof YouTubeError)) return 'YouTube couldn’t be reached. Try again.';
  if (isQuota(err.reason)) return 'YouTube’s daily allowance for Onda is used up.';
  if (part === 'thumbnail' && err.status === 403)
    return 'YouTube takes custom thumbnails once the channel is verified (youtube.com/verify).';
  if (err.status === 401 || err.status === 403)
    return 'YouTube refused. Disconnect and connect your account again.';
  return `YouTube didn’t take it (${err.reason || err.status}).`;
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
      return { platform, state: 'failed', applied: [], reason: youTubeReason(err, 'details') };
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
      problems.push(youTubeReason(err, 'details'));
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
        problems.push(youTubeReason(err, 'thumbnail'));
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

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
