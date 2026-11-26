import type { Channel } from './mixerModel';
import { dbToGain } from './levels';
import { eqStages, type FilterStage } from './eqFilters';

/**
 * What a channel's settings mean for its sound chain, as plain numbers (the strip only sets
 * them). A section that's off gets values that leave the sound as it is, so turning it on or off
 * never rewires anything (no clicks).
 */
export interface StripParams {
  trim: number;
  delaySec: number;
  /** The gate's threshold in dBFS; GATE_OFF lets everything through. */
  gateDb: number;
  /** The low cut's four biquads, the high cut's, and the six EQ bands (WebAudio's own values). */
  hpf: FilterStage[];
  lpf: FilterStage[];
  bands: FilterStage[];
  comp: {
    thresholdDb: number;
    ratio: number;
    kneeDb: number;
    attackSec: number;
    releaseSec: number;
  };
  makeup: number;
  /** The fader (and mute). */
  fader: number;
  pan: number;
  /** Sends after the fader: to the stream (Master) and to your headphones (bus A). */
  toMaster: number;
  toMonitor: number;
}

export const GATE_OFF = -100;
/** WebAudio's compressor releases in at most 1 s. */
const MAX_RELEASE_SEC = 1;

const NEUTRAL_COMP = { thresholdDb: 0, ratio: 1, kneeDb: 0, attackSec: 0.003, releaseSec: 0.25 };

/** Is any channel soloed? Then your headphones hear only the soloed ones (the stream is unchanged). */
export const anySolo = (channels: readonly Channel[]): boolean => channels.some((c) => c.solo);

export function stripParams(ch: Channel, soloActive: boolean): StripParams {
  const comp = ch.comp.on;
  return {
    trim: dbToGain(ch.trimDb),
    delaySec: ch.delayMs / 1000,
    gateDb: ch.gate.on ? ch.gate.thresholdDb : GATE_OFF,
    ...eqStages(ch.eq),
    comp: comp
      ? {
          thresholdDb: ch.comp.thresholdDb,
          ratio: ch.comp.ratio,
          kneeDb: 6,
          attackSec: ch.comp.attackMs / 1000,
          releaseSec: Math.min(MAX_RELEASE_SEC, ch.comp.releaseMs / 1000),
        }
      : NEUTRAL_COMP,
    makeup: comp ? dbToGain(ch.comp.makeupDb) : 1,
    fader: ch.muted ? 0 : dbToGain(ch.volumeDb),
    pan: ch.pan,
    toMaster: ch.buses.master ? 1 : 0,
    // Desktop audio is already on your speakers; sending it back out would loop through the
    // capture and feed back.
    toMonitor: ch.kind !== 'desktop' && ch.buses.a && (!soloActive || ch.solo) ? 1 : 0,
  };
}
