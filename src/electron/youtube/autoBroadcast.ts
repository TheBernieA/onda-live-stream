import { z } from 'zod';
import type { Logger } from '../../engine/logger';
import type { Fetch } from '../accounts/google';
import {
  DEFAULT_BROADCAST,
  type BroadcastInfo,
  type BroadcastSettings,
  type KeyChannel,
  type YouTubeEventResult,
} from '../ipcContract';
import { forYouTube, YOUTUBE_DESCRIPTION_MAX, YOUTUBE_TITLE_MAX } from '../liveInfo/youtubeInfo';
import {
  isQuota,
  reasonOf,
  YOUTUBE_API,
  YouTubeError,
  youtubeGet,
  type YouTubeGet,
} from './broadcasts';

/**
 * The YouTube event for a stream, made by Onda: when Onda goes live on a key no event uses, it
 * creates one (title, description, privacy from the studio) and binds the key to it, so the
 * stream shows without a trip to YouTube Studio. An event already set up on the key (scheduled
 * in Studio) is used as it is. The events Onda made are ended when the stream ends.
 */

/** A broadcast that's finished: never reused. */
const DONE = new Set(['complete', 'revoked']);

const BoundSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        status: z.object({ lifeCycleStatus: z.string().optional() }).optional(),
        contentDetails: z.object({ boundStreamId: z.string().optional() }).optional(),
      }),
    )
    .optional(),
});

/** The open broadcast this key (its stream id) feeds, or null. */
export async function boundBroadcast(
  get: YouTubeGet,
  streamId: string,
): Promise<{ id: string; state: string } | null> {
  const items =
    BoundSchema.parse(
      await get(
        `${YOUTUBE_API}/liveBroadcasts?part=id,status,contentDetails&mine=true&broadcastType=all&maxResults=25`,
      ),
    ).items ?? [];
  const b = items.find(
    (x) =>
      x.contentDetails?.boundStreamId === streamId && !DONE.has(x.status?.lifeCycleStatus ?? ''),
  );
  return b ? { id: b.id, state: b.status?.lifeCycleStatus ?? '' } : null;
}

/** The event's title: the studio's, else one with the date (YouTube needs a title). */
export function eventTitle(title: string, now: Date): string {
  const own = forYouTube(title, YOUTUBE_TITLE_MAX);
  if (own) return own;
  const day = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `Live stream · ${day}`;
}

type Send = (url: string, method: 'POST', body?: unknown) => Promise<unknown>;

function youtubeSend(fetchFn: Fetch, token: string): Send {
  return async (url, method, body) => {
    const res = await fetchFn(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!res.ok) throw new YouTubeError(res.status, await reasonOf(res));
    return (await res.json()) as unknown;
  };
}

const IdSchema = z.object({ id: z.string() });

/**
 * Create a broadcast for now and bind the key's stream to it; its id. It starts by itself when
 * the video arrives (no monitor stream, so it can go straight to live) and Onda ends it.
 */
export async function createBroadcast(
  send: Send,
  streamId: string,
  info: BroadcastInfo,
  now: Date,
): Promise<string> {
  const { id } = IdSchema.parse(
    await send(`${YOUTUBE_API}/liveBroadcasts?part=snippet,status,contentDetails`, 'POST', {
      snippet: {
        title: eventTitle(info.title, now),
        description: forYouTube(info.description, YOUTUBE_DESCRIPTION_MAX),
        scheduledStartTime: now.toISOString(),
      },
      status: { privacyStatus: info.privacy },
      contentDetails: {
        enableAutoStart: true,
        enableAutoStop: false,
        latencyPreference: info.latency,
        enableDvr: true,
        monitorStream: { enableMonitorStream: false },
      },
    }),
  );
  await send(
    `${YOUTUBE_API}/liveBroadcasts/bind?id=${encodeURIComponent(id)}&part=id&streamId=${encodeURIComponent(streamId)}`,
    'POST',
  );
  return id;
}

/** Move a broadcast on (to 'live', or 'complete' to end it). */
export function transition(send: Send, id: string, to: 'live' | 'complete'): Promise<unknown> {
  return send(
    `${YOUTUBE_API}/liveBroadcasts/transition?broadcastStatus=${to}&id=${encodeURIComponent(id)}&part=status`,
    'POST',
  );
}

const StreamStatusSchema = z.object({
  items: z
    .array(z.object({ status: z.object({ streamStatus: z.string().optional() }).optional() }))
    .optional(),
});

/** Why YouTube said no, in words for the creator. */
export function eventFailure(err: unknown): string {
  if (!(err instanceof YouTubeError)) return 'YouTube couldn’t be reached.';
  if (isQuota(err.reason)) return 'YouTube’s daily allowance for Onda is used up.';
  if (err.reason === 'liveStreamingNotEnabled' || err.reason === 'livePermissionBlocked')
    return 'Live streaming isn’t enabled on this channel yet (YouTube Studio › Go live enables it; it can take a day).';
  if (err.status === 401 || err.status === 403)
    return 'YouTube refused. Disconnect and connect your account again.';
  return `YouTube didn’t take it (${err.reason || err.status}).`;
}

/** Between looks at a new event, to start it if YouTube's auto-start doesn't. */
const START_WAITS_MS = [8000, 10_000, 15_000];
/** Mid-stream, an event that went away is made again at most this often per key. */
const HEAL_GAP_MS = 2 * 60_000;

export interface AutoBroadcastDeps {
  /** Whose channel each of these destinations' keys opens (with its stream id). */
  channels: (destinationIds: string[]) => Promise<KeyChannel[]>;
  accessToken: (channelId: string) => Promise<string | null>;
  fetch: Fetch;
  post: (r: YouTubeEventResult) => void;
  log: Logger;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

/**
 * Makes sure each YouTube key Onda streams to has an event while it streams: `prepare` on going
 * live, `heal` when YouTube later says the key feeds none (an event ended in Studio), `finish`
 * when the stream ends (ends the events Onda made). One step at a time, so two never race to
 * make the same event.
 */
export class AutoBroadcast {
  private queue: Promise<unknown> = Promise.resolve();
  /** This stream's title and description (null: not streaming, or Onda doesn't make events). */
  private text: { title: string; description: string } | null = null;
  /** Each key's event settings (its destination's privacy and delay), for remaking one. */
  private settings = new Map<string, BroadcastSettings>();
  /** Events Onda made this stream: channel, id. */
  private made: { channelId: string; id: string }[] = [];
  private healedAt = new Map<string, number>();

  constructor(private readonly d: AutoBroadcastDeps) {}

  private enqueue<T>(step: () => Promise<T>): Promise<T> {
    const run = this.queue.catch(() => undefined).then(step);
    this.queue = run;
    return run;
  }

  /**
   * Going live on these destinations: give each YouTube key an event, with this stream's title
   * and description and its destination's privacy and delay (`settingsOf`).
   */
  prepare(
    destinationIds: string[],
    text: { title: string; description: string },
    settingsOf: (destinationId: string) => BroadcastSettings = () => DEFAULT_BROADCAST,
  ): Promise<void> {
    this.text = { title: text.title, description: text.description };
    return this.enqueue(async () => {
      const found = await this.d.channels(destinationIds).catch(() => []);
      const seen = new Set<string>();
      for (const [i, c] of found.entries()) {
        // A key from a channel Onda isn't signed in to: it can't make that channel's event.
        if (c.state === 'other')
          this.d.post({
            state: 'failed',
            channel: 'YouTube',
            reason:
              'The stream key is from a channel Onda isn’t connected to, so Onda can’t create its event.',
          });
        if (c.state !== 'channel' || !c.streamId || seen.has(c.streamId)) continue;
        seen.add(c.streamId);
        const id = destinationIds[i];
        this.settings.set(c.streamId, id === undefined ? DEFAULT_BROADCAST : settingsOf(id));
        await this.ensure(c.id, c.name, c.streamId, true);
      }
    });
  }

  /** Mid-stream, YouTube says this key feeds no event: make one again (not too often). */
  heal(channel: { id: string; name: string }, streamId: string): void {
    if (!this.text) return;
    const now = (this.d.now ?? Date.now)();
    if (now - (this.healedAt.get(streamId) ?? -Infinity) < HEAL_GAP_MS) return;
    this.healedAt.set(streamId, now);
    void this.enqueue(() => this.ensure(channel.id, channel.name, streamId, false));
  }

  /** The stream ended: end the events Onda made for it (one it found stays as it was). */
  finish(): Promise<void> {
    const made = this.made;
    this.made = [];
    this.text = null;
    this.settings.clear();
    this.healedAt.clear();
    return this.enqueue(async () => {
      for (const m of made) {
        const token = await this.d.accessToken(m.channelId).catch(() => null);
        if (!token) continue;
        await transition(youtubeSend(this.d.fetch, token), m.id, 'complete').then(
          () => this.d.log.info('youtube event ended', { videoId: m.id }),
          (err: unknown) =>
            this.d.log.warn('youtube event not ended', { reason: eventFailure(err) }),
        );
      }
    });
  }

  /** `sayExisting`: tell the page about an event already there (going live, not a re-check). */
  private async ensure(
    channelId: string,
    channelName: string,
    streamId: string,
    sayExisting: boolean,
  ): Promise<void> {
    if (!this.text) return;
    const info: BroadcastInfo = {
      ...this.text,
      ...(this.settings.get(streamId) ?? DEFAULT_BROADCAST),
    };
    const token = await this.d.accessToken(channelId).catch(() => null);
    if (!token) return;
    const get = youtubeGet(this.d.fetch, token);
    const send = youtubeSend(this.d.fetch, token);
    try {
      const bound = await boundBroadcast(get, streamId);
      if (bound) {
        this.d.log.info('youtube event found', { state: bound.state });
        if (sayExisting) this.d.post({ state: 'existing', channel: channelName });
        return;
      }
      const id = await createBroadcast(send, streamId, info, new Date((this.d.now ?? Date.now)()));
      this.made.push({ channelId, id });
      this.d.log.info('youtube event created', {
        privacy: info.privacy,
        latency: info.latency,
        videoId: id,
      });
      this.d.post({ state: 'created', channel: channelName, privacy: info.privacy, videoId: id });
      void this.startWhenFlowing(get, send, id, streamId);
    } catch (err) {
      const reason = eventFailure(err);
      this.d.log.warn('youtube event not created', { reason });
      this.d.post({ state: 'failed', channel: channelName, reason });
    }
  }

  /**
   * Auto-start begins an event when video starts arriving; video that was already arriving
   * when the key was bound may not count as starting, so if the event still waits while YouTube
   * receives the stream, start it.
   */
  private async startWhenFlowing(
    get: YouTubeGet,
    send: Send,
    id: string,
    streamId: string,
  ): Promise<void> {
    for (const ms of START_WAITS_MS) {
      await (this.d.wait ?? sleep)(ms);
      if (!this.made.some((m) => m.id === id)) return; // the stream ended meanwhile
      try {
        const bound = await boundBroadcast(get, streamId);
        if (!bound || bound.id !== id) return;
        if (bound.state === 'live' || bound.state === 'liveStarting') return;
        const stream = StreamStatusSchema.parse(
          await get(`${YOUTUBE_API}/liveStreams?part=status&id=${encodeURIComponent(streamId)}`),
        ).items?.[0]?.status?.streamStatus;
        if (bound.state === 'ready' && stream === 'active') {
          await transition(send, id, 'live');
          this.d.log.info('youtube event started');
          return;
        }
      } catch (err) {
        this.d.log.warn('youtube event start check failed', { reason: eventFailure(err) });
      }
    }
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
