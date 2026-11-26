import { z } from 'zod';
import { SceneBackgroundSchema } from '../backgrounds/sceneBackground';

/**
 * Cover: one press hides Live behind a picture (and, if chosen, music fading in), whatever the
 * scene shows, for when something shouldn't be seen. Pure settings and helpers; the store is
 * state/cover.ts.
 */

export const COVER_COUNTDOWNS = [0, 1, 2, 5, 10, 15] as const;

export const CoverSettingsSchema = z.object({
  /** The picture: one of Onda's backgrounds, the creator's picture or video, or plain dark. */
  image: SceneBackgroundSchema,
  title: z.string().max(80),
  subtitle: z.string().max(120),
  /** Minutes for a "Back in m:ss" countdown; 0 = none. */
  countdown: z.union(COVER_COUNTDOWNS.map((n) => z.literal(n))),
  /** A track from Media that fades in under the cover; null = silence. */
  musicId: z.string().max(64).nullable(),
  /** 0–1. */
  volume: z.number().min(0).max(1),
  /** How long the picture and the music take to fade in and out. */
  fadeMs: z.number().int().min(0).max(5000),
  /** Microphones go quiet while covered, and come back as they were. */
  muteMics: z.boolean(),
  /**
   * The microphones the cover muted (saved too: if Onda quits while covered, they're unmuted on
   * the next launch instead of staying muted with nothing to undo it).
   */
  muted: z.array(z.string().max(64)).max(32).prefault([]),
});
export type CoverSettings = z.infer<typeof CoverSettingsSchema>;

export const DEFAULT_COVER: CoverSettings = {
  image: { kind: 'preset', id: 'aurora' },
  title: 'Be right back',
  subtitle: '',
  countdown: 0,
  musicId: null,
  volume: 0.5,
  fadeMs: 800,
  muteMics: true,
  muted: [],
};

/** The cover without a file that left Media (its music, or its picture). */
export function coverWithoutMedia(c: CoverSettings, mediaId: string): Partial<CoverSettings> {
  return {
    ...(c.musicId === mediaId ? { musicId: null } : {}),
    ...(c.image.kind === 'media' && c.image.mediaId === mediaId
      ? { image: DEFAULT_COVER.image }
      : {}),
  };
}

/** The cover uses this file. */
export const coverUses = (c: CoverSettings, mediaId: string): boolean =>
  Object.keys(coverWithoutMedia(c, mediaId)).length > 0;

/** "4:05" left until `endsAt`, never below 0:00. */
export function countdownText(endsAt: number, now: number): string {
  const s = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * The music's level `elapsed` ms into a fade from `from` to `to` lasting `ms` (an ease, so it
 * neither jumps in nor drops off).
 */
export function fadeLevel(from: number, to: number, elapsed: number, ms: number): number {
  if (ms <= 0 || elapsed >= ms) return to;
  const t = Math.max(0, elapsed) / ms;
  const eased = t * t * (3 - 2 * t);
  return from + (to - from) * eased;
}

/** Which microphones to mute now: the ones that are on (to turn back on when uncovered). */
export function micsToMute(
  channels: readonly { id: string; kind: string; muted: boolean }[],
): string[] {
  return channels.filter((c) => c.kind === 'mic' && !c.muted).map((c) => c.id);
}
