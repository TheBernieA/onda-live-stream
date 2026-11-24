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
  /** The capture device (an id from enumerateDevices), or 'default' for the system's. */
  deviceId: z.string().min(1).max(300).default('default'),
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
  /** Locked: its controls ignore clicks, drags, the wheel and keys (no accidental changes). */
  locked: z.boolean().prefault(false),
});
export type Channel = z.infer<typeof ChannelSchema>;

export const MasterSchema = z.object({
  volumeDb: db(-60, 10).nullable(),
  muted: z.boolean(),
  locked: z.boolean().prefault(false),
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
    deviceId: 'default',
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
    locked: false,
  };
}

/**
 * Mic/Auxiliary inputs 1–4 (Settings › Audio). Each slot is a mixer channel while it has a
 * device, and no channel while it's disabled: the mixer stays the one place inputs live.
 */
export const MIC_SLOTS = 4;
export const slotChannelId = (slot: number): string => (slot === 0 ? 'mic' : `mic-${slot + 1}`);
export const slotName = (slot: number): string =>
  slot === 0 ? 'Microphone' : `Mic/Aux ${slot + 1}`;

/** The slot's device id, or null when the slot is disabled. */
export function slotDevice(channels: readonly Channel[], slot: number): string | null {
  return channels.find((c) => c.id === slotChannelId(slot))?.deviceId ?? null;
}

/**
 * Give a slot a device (adding its channel after the slots before it, keeping its mixer settings
 * if it exists), or disable it (null: its channel goes).
 */
export function setSlotDevice(
  channels: readonly Channel[],
  slot: number,
  deviceId: string | null,
): Channel[] {
  const id = slotChannelId(slot);
  if (deviceId === null) return channels.filter((c) => c.id !== id);
  if (channels.some((c) => c.id === id))
    return channels.map((c) => (c.id === id ? { ...c, deviceId } : c));
  const earlier = new Set(Array.from({ length: slot }, (_, i) => slotChannelId(i)));
  let at = 0;
  channels.forEach((c, i) => {
    if (earlier.has(c.id)) at = i + 1;
  });
  const next = [...channels];
  next.splice(at, 0, { ...newChannel(id, slotName(slot), 'mic'), deviceId });
  return next;
}
