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

const INPUT_KINDS = ['mic', 'desktop', 'media', 'guest'] as const;
export type InputKind = (typeof INPUT_KINDS)[number];

const db = (lo: number, hi: number) => z.number().min(lo).max(hi);

/** How far an EQ band can boost or cut. */
export const EQ_MAX_DB = 18;
/** The EQ's bands: shelves at the ends, four bells between (each band can change its shape). */
export const EQ_BAND_COUNT = 6;
export const EQ_BAND_TYPES = ['bell', 'lowShelf', 'highShelf', 'notch'] as const;
export type EqBandType = (typeof EQ_BAND_TYPES)[number];
/** The low and high cut's steepness, in dB per octave. */
export const CUT_SLOPES = [12, 24, 48] as const;
export type CutSlope = (typeof CUT_SLOPES)[number];
const Slope = z.union([z.literal(12), z.literal(24), z.literal(48)]);

const EqBandSchema = z.object({
  type: z.enum(EQ_BAND_TYPES),
  /** Off: this band is left out (its settings kept). */
  on: z.boolean().default(true),
  hz: db(20, 20_000),
  db: db(-EQ_MAX_DB, EQ_MAX_DB).default(0),
  /** Width (higher is narrower); shelves have none in WebAudio. */
  q: z.number().min(0.1).max(18).default(1),
});
export type EqBand = z.infer<typeof EqBandSchema>;

/** Where each band sits until moved: spread over the range a voice or an instrument uses. */
export const EQ_DEFAULT_BANDS: readonly EqBand[] = [
  { type: 'lowShelf', on: true, hz: 100, db: 0, q: 0.7 },
  { type: 'bell', on: true, hz: 250, db: 0, q: 1 },
  { type: 'bell', on: true, hz: 800, db: 0, q: 1 },
  { type: 'bell', on: true, hz: 2500, db: 0, q: 1 },
  { type: 'bell', on: true, hz: 6000, db: 0, q: 1 },
  { type: 'highShelf', on: true, hz: 10_000, db: 0, q: 0.7 },
];

const EqObject = z.object({
  /** Off: the bands are bypassed (the cuts stay: they protect the sound, not colour it). */
  on: z.boolean(),
  /** Low cut (high-pass): rumble and handling noise off. */
  lowCut: z.boolean(),
  lowCutHz: db(20, 400).default(80),
  lowCutSlope: Slope.default(12),
  /** High cut (low-pass): hiss and harshness off. */
  highCut: z.boolean().default(false),
  highCutHz: db(1000, 20_000).default(16_000),
  highCutSlope: Slope.default(12),
  bands: z.array(EqBandSchema).length(EQ_BAND_COUNT),
});
export type Eq = z.infer<typeof EqObject>;

/** A flat EQ (the cuts off unless asked). */
export function eqDefaults(o: { on?: boolean; lowCut?: boolean } = {}): Eq {
  return {
    on: o.on ?? true,
    lowCut: o.lowCut ?? false,
    lowCutHz: 80,
    lowCutSlope: 12,
    highCut: false,
    highCutHz: 16_000,
    highCutSlope: 12,
    bands: EQ_DEFAULT_BANDS.map((b) => ({ ...b })),
  };
}

/**
 * The 3-band EQ of earlier versions (a low shelf at 120 Hz, a bell at 1 kHz, a high shelf at
 * 8 kHz, and an 80 Hz low cut that followed the EQ switch): its settings move into the bands that
 * do the same, so a saved mix sounds as it did.
 */
function fromThreeBand(v: unknown): unknown {
  if (!v || typeof v !== 'object' || 'bands' in v) return v;
  const o = v as Record<string, unknown>;
  const num = (k: string): number => (typeof o[k] === 'number' ? o[k] : 0);
  const on = o.on !== false;
  const eq = eqDefaults({ on, lowCut: on && o.lowCut === true });
  const [low, , mid, , , high] = eq.bands;
  if (low) Object.assign(low, { hz: 120, db: num('low') });
  if (mid) Object.assign(mid, { hz: 1000, db: num('mid'), q: 0.9 });
  if (high) Object.assign(high, { hz: 8000, db: num('high') });
  return eq;
}
const EqSchema = z.preprocess(fromThreeBand, EqObject);

/** Why desktop audio is silent: no permission (macOS: System Audio Recording), or no support. */
export type DesktopAudioProblem = 'permission' | 'unsupported';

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
  eq: EqSchema,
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
  /** The sound desk channel this one is linked to (channel window › Desk), or none. */
  deskChannel: z.number().int().min(1).max(128).nullable().prefault(null),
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
    // A voice: rumble off, a little air on top.
    eq: EqSchema.parse({ on: voice, lowCut: voice, low: 0, mid: 0, high: voice ? 2 : 0 }),
    comp: { on: voice, thresholdDb: -18, ratio: 3, attackMs: 5, releaseMs: 120, makeupDb: 2 },
    gate: { on: false, thresholdDb: -50 },
    denoise: voice,
    locked: false,
    deskChannel: null,
  };
}

/** A channel's EQ and dynamics as a new channel of its kind starts (what Reset goes back to). */
export function startingProcessing(kind: InputKind): Pick<Channel, 'eq' | 'comp' | 'gate'> {
  const { eq, comp, gate } = newChannel('reset', 'reset', kind);
  return { eq, comp, gate };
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

/**
 * The channels with one moved so it ends up at `index` (its place among the others, 0 = top).
 * The same list when it isn't there. Pure.
 */
export function moveChannel(channels: readonly Channel[], id: string, index: number): Channel[] {
  const from = channels.findIndex((c) => c.id === id);
  const moving = channels[from];
  if (from < 0 || !moving) return [...channels];
  const rest = channels.filter((c) => c.id !== id);
  const at = Math.min(Math.max(0, index), rest.length);
  return [...rest.slice(0, at), moving, ...rest.slice(at)];
}
