import type { Logger } from '../../engine/logger';
import type { Fetch } from '../accounts/google';
import type { ChannelStreamKeys, ConnectedAccount, KeyChannel } from '../ipcContract';
import { channelStreams, type ChannelStream } from './broadcasts';
import { YouTubeError, youtubeGet } from './client';

/** How long a channel's list of keys is trusted before it's read again. */
const FRESH_MS = 10 * 60_000;
/** A key not found: lists older than this are read again first (it may be a brand-new key). */
const RECHECK_MS = 20_000;

export interface KeyChannelsDeps {
  /** The connected YouTube channels. */
  channels: () => Promise<ConnectedAccount[]>;
  accessToken: (channelId: string) => Promise<string | null>;
  dropToken: (channelId: string) => void;
  /** A destination's saved stream key (main only). */
  getKey: (destinationId: string) => Promise<string | null>;
  saveKey: (destinationId: string, key: string) => Promise<void>;
  fetch: Fetch;
  log: Logger;
  now?: () => number;
}

/**
 * Which connected YouTube channel a stream key opens. YouTube can't be asked "whose key is
 * this?", but each connected channel can list its own keys, so a key is matched against those.
 * One Google account can hold several channels (Brand Accounts): each is connected on its own.
 * Keys never leave main: the page learns a channel's id and name.
 */
export class KeyChannels {
  private lists = new Map<string, { streams: ChannelStream[]; at: number }>();

  constructor(private readonly d: KeyChannelsDeps) {}

  /** Forget the lists (an account was connected or disconnected). */
  invalidate(): void {
    this.lists.clear();
  }

  async ofDestination(destinationId: string): Promise<KeyChannel> {
    const key = await this.d.getKey(destinationId);
    return key ? this.ofKey(key) : { state: 'noKey' };
  }

  async ofKey(rawKey: string): Promise<KeyChannel> {
    const key = rawKey.trim();
    const channels = await this.d.channels();
    if (channels.length === 0) return { state: 'notConnected' };
    let unsure = false;
    for (const maxAge of [FRESH_MS, RECHECK_MS]) {
      unsure = false;
      for (const ch of channels) {
        const streams = await this.streamsOf(ch.id, maxAge).catch(() => null);
        const found = streams?.find((s) => s.key === key);
        if (!streams) unsure = true;
        else if (found)
          return {
            state: 'channel',
            platform: 'youtube',
            id: ch.id,
            name: ch.name,
            streamId: found.id,
          };
      }
    }
    return { state: unsure ? 'unknown' : 'other' };
  }

  /**
   * A connected channel's reusable keys by name; 'liveOff' when YouTube hasn't turned live
   * streaming on for the channel yet (it says liveStreamingNotEnabled), null when they couldn't be
   * read otherwise.
   */
  async streamKeys(channelId: string): Promise<ChannelStreamKeys> {
    try {
      const streams = await this.streamsOf(channelId, RECHECK_MS);
      return streams.map(({ id, title, created, active }) => ({
        id,
        title,
        ...(created !== undefined ? { created } : {}),
        ...(active ? { active } : {}),
      }));
    } catch (err) {
      return err instanceof YouTubeError && err.reason === 'liveStreamingNotEnabled'
        ? 'liveOff'
        : null;
    }
  }

  /** Save one of a connected channel's keys as a destination's key; false if it's gone. */
  async useStreamKey(destinationId: string, channelId: string, streamId: string): Promise<boolean> {
    const streams = await this.streamsOf(channelId, FRESH_MS).catch(() => null);
    const stream = streams?.find((s) => s.id === streamId);
    if (!stream) return false;
    await this.d.saveKey(destinationId, stream.key);
    return true;
  }

  private async streamsOf(channelId: string, maxAge: number): Promise<ChannelStream[]> {
    const now = (this.d.now ?? Date.now)();
    const cached = this.lists.get(channelId);
    if (cached && now - cached.at < maxAge) return cached.streams;
    const token = await this.d.accessToken(channelId);
    if (!token) throw new Error('channel not connected');
    try {
      const streams = await channelStreams(youtubeGet(this.d.fetch, token));
      this.lists.set(channelId, { streams, at: now });
      return streams;
    } catch (err) {
      if (err instanceof YouTubeError && err.status === 401) this.d.dropToken(channelId);
      this.d.log.warn('stream keys not read', {
        status: err instanceof YouTubeError ? err.status : 0,
        reason: err instanceof YouTubeError ? err.reason : '',
      });
      throw err;
    }
  }
}
