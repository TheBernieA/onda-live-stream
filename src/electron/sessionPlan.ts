import { z } from 'zod';
import { StreamSettingsSchema, type StreamDestination } from '../engine/types';
import { BROADCAST_LATENCY, BROADCAST_PRIVACY } from './ipcContract';

/**
 * What the studio sends to go live: its channels as it keeps them, and the stream settings.
 * Pure helpers turning those into what the engine takes.
 */

/** Onda's channel kinds (the studio's PlatformId). */
const SessionDestinationSchema = z.object({
  id: z.string().min(1).max(64),
  platform: z.enum(['youtube', 'twitch', 'facebook', 'kick', 'custom', 'srt']),
  name: z.string().min(1).max(60),
  /** The server (Twitch, Kick, custom) or receiver address (SRT/UDP); '' where Onda knows it. */
  url: z.string().max(500),
  enabled: z.boolean(),
  /** Facebook: the Page Onda makes the live video on (no key pasted). */
  page: z.object({ id: z.string().min(1).max(64), name: z.string().max(200) }).optional(),
});
export type SessionDestination = z.infer<typeof SessionDestinationSchema>;

/** Twitch's usual ingest, when a Twitch channel has no server of its own set. */
const TWITCH_INGEST = 'rtmp://live.twitch.tv/app';

/**
 * A studio channel as the engine knows destinations: YouTube and Facebook by name (the engine
 * has their secure ingests), Twitch, Kick and custom servers as RTMP(S) addresses, SRT/UDP
 * receivers as direct links.
 */
export function toEngineDestination(d: SessionDestination): StreamDestination {
  const base = { id: d.id, name: d.name, enabled: d.enabled };
  switch (d.platform) {
    case 'youtube':
    case 'facebook':
      return { ...base, kind: d.platform, url: '' };
    case 'twitch':
      return { ...base, kind: 'custom', url: d.url.trim() || TWITCH_INGEST };
    case 'kick':
    case 'custom':
      return { ...base, kind: 'custom', url: d.url.trim() };
    case 'srt':
      return { ...base, kind: 'direct', url: d.url.trim() };
  }
}

/** Where recordings go when no folder is chosen: Movies/Videos › Onda. */
export const recordingFolder = (
  chosen: string | null,
  videos: string,
  join: (...p: string[]) => string,
): string => chosen ?? join(videos, 'Onda');

/** Go live / record, as the studio asks (checked in main). */
export const SessionRequestSchema = z.object({
  stream: z.boolean(),
  record: z.boolean(),
  destinations: z.array(SessionDestinationSchema).max(8),
  settings: StreamSettingsSchema,
  /** For the YouTube event Onda makes when a key has none (absent: Onda doesn't make one). */
  broadcast: z
    .object({
      title: z.string().max(500),
      description: z.string().max(5000),
      /** Each YouTube destination's privacy and delay, by destination id. */
      events: z
        .record(
          z.string().max(64),
          z.object({
            privacy: z.enum(BROADCAST_PRIVACY),
            latency: z.enum(BROADCAST_LATENCY),
          }),
        )
        .default({}),
    })
    .optional(),
});

export const SessionStopSchema = z.object({ stream: z.boolean(), record: z.boolean() });
export type SessionStartRequest = z.input<typeof SessionRequestSchema>;
