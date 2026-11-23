import { z } from 'zod';

/**
 * The mixer's settings, vMix-style: every input has a fader, mute, solo, routing to buses, trim,
 * pan, sync delay and its own processing (EQ, compressor, gate, noise suppression). The sound
 * engine that applies them is Lampstand's WebAudio mixer (roadmap step 4).
 */

/**
 * Buses: Master is what the stream and recording hear; A is your headphones (monitoring);
 * B is the guests' return, a mix-minus so a caller never hears themselves back.
 */
export const BUSES = ['master', 'a', 'b'] as const;
export type Bus = (typeof BUSES)[number];
export const BUS_INFO: Record<Bus, { short: string; name: string; hint: string }> = {
  master: { short: 'M', name: 'Master', hint: 'What the stream and recording hear' },
  a: { short: 'A', name: 'Bus A · Monitor', hint: 'Your headphones' },
  b: { short: 'B', name: 'Bus B · Guests', hint: 'Mix-minus sent to guests on a call' },
};

export const INPUT_KINDS = ['mic', 'desktop', 'media', 'guest'] as const;
export type InputKind = (typeof INPUT_KINDS)[number];

const db = (lo: number, hi: number) => z.number().min(lo).max(hi);

export const ChannelSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(40),
  kind: z.enum(INPUT_KINDS),
  /** Fader level in dB; null is the fader all the way down (silence). */
  volumeDb: db(-60, 10).nullable(),
  muted: z.boolean(),
  solo: z.boolean(),
  buses: z.object({ master: z.boolean(), a: z.boolean(), b: z.boolean() }),
  trimDb: db(-20, 20),
  pan: z.number().min(-1).max(1),
  /** Delays this input to line it up with a slower camera. */
  delayMs: z.number().int().min(0).max(1000),
  eq: z.object({
    on: z.boolean(),
    /** High-pass filter: removes rumble below ~80 Hz. */
    lowCut: z.boolean(),
    low: db(-12, 12),
    mid: db(-12, 12),
    high: db(-12, 12),
  }),
  comp: z.object({
    on: z.boolean(),
    thresholdDb: db(-60, 0),
    ratio: z.number().min(1).max(20),
    attackMs: z.number().min(0.1).max(200),
    releaseMs: z.number().min(10).max(2000),
    makeupDb: db(0, 24),
  }),
  gate: z.object({ on: z.boolean(), thresholdDb: db(-80, 0) }),
  denoise: z.boolean(),
});
export type Channel = z.infer<typeof ChannelSchema>;

export const MasterSchema = z.object({
  volumeDb: db(-60, 10).nullable(),
  muted: z.boolean(),
  /** Brick-wall limiter on the stream bus: nothing goes over the ceiling. */
  limiter: z.object({ on: z.boolean(), ceilingDb: db(-12, 0) }),
});
export type Master = z.infer<typeof MasterSchema>;

export function newChannel(id: string, name: string, kind: InputKind): Channel {
  const voice = kind === 'mic' || kind === 'guest';
  return {
    id,
    name,
    kind,
    volumeDb: 0,
    muted: false,
    solo: false,
    buses: { master: true, a: true, b: kind !== 'guest' },
    trimDb: 0,
    pan: 0,
    delayMs: 0,
    eq: { on: voice, lowCut: voice, low: 0, mid: 0, high: voice ? 2 : 0 },
    comp: { on: voice, thresholdDb: -18, ratio: 3, attackMs: 5, releaseMs: 120, makeupDb: 2 },
    gate: { on: false, thresholdDb: -50 },
    denoise: voice,
  };
}
