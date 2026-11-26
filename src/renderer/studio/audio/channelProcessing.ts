import { fitProcessing, type FitNote, type ProcessingCaps } from '../../../engine/audio/processing';
import type {
  Filter,
  FilterKind,
  PresetScope,
  Processing,
} from '../../../engine/audio/processingSchema';
import {
  CUT_SLOPES,
  EQ_BAND_COUNT,
  EQ_DEFAULT_BANDS,
  EQ_MAX_DB,
  type Channel,
  type CutSlope,
  type EqBand,
  type EqBandType,
} from './mixerModel';

/**
 * Onda's channels and the device-neutral processing presets, imported EQs and sound desks use
 * (`engine/audio/processing.ts`): out, and back in fitted to what a channel can do.
 */

/** What an Onda channel can do (the mixer schema's limits). */
export const ONDA_CAPS: ProcessingCaps = {
  bands: EQ_BAND_COUNT,
  bandKinds: ['bell', 'lowShelf', 'highShelf', 'notch'],
  hz: { min: 20, max: 20_000 },
  db: { min: -EQ_MAX_DB, max: EQ_MAX_DB },
  q: { min: 0.1, max: 18 },
  lowCut: { hz: { min: 20, max: 400 }, slopes: CUT_SLOPES },
  highCut: { hz: { min: 1000, max: 20_000 }, slopes: CUT_SLOPES },
  gate: { thresholdDb: { min: -80, max: 0 } },
  comp: {
    thresholdDb: { min: -60, max: 0 },
    ratio: { min: 1, max: 20 },
    attackMs: { min: 0.1, max: 200 },
    releaseMs: { min: 10, max: 2000 },
    makeupDb: { min: 0, max: 24 },
  },
};

const TO_FILTER: Record<EqBandType, FilterKind> = {
  bell: 'bell',
  lowShelf: 'lowShelf',
  highShelf: 'highShelf',
  notch: 'notch',
};
const TO_BAND: Partial<Record<FilterKind, EqBandType>> = {
  bell: 'bell',
  lowShelf: 'lowShelf',
  highShelf: 'highShelf',
  notch: 'notch',
};

/** A channel's processing, device-neutral (`eq`: the EQ and cuts only). */
export function channelProcessing(ch: Channel, scope: PresetScope = 'all'): Processing {
  const { eq } = ch;
  const filters: Filter[] = [];
  if (eq.lowCut)
    filters.push({
      kind: 'lowCut',
      on: true,
      hz: eq.lowCutHz,
      db: 0,
      q: 0.71,
      slope: eq.lowCutSlope,
    });
  if (eq.highCut)
    filters.push({
      kind: 'highCut',
      on: true,
      hz: eq.highCutHz,
      db: 0,
      q: 0.71,
      slope: eq.highCutSlope,
    });
  for (const b of eq.bands)
    filters.push({ kind: TO_FILTER[b.type], on: b.on, hz: b.hz, db: b.db, q: b.q });
  const p: Processing = { eqOn: eq.on, filters };
  if (scope === 'all') {
    p.gate = { ...ch.gate };
    p.comp = { ...ch.comp };
  }
  return p;
}

const nearestSlope = (s: number | undefined): CutSlope =>
  CUT_SLOPES.reduce((a, b) => (Math.abs(b - (s ?? 12)) < Math.abs(a - (s ?? 12)) ? b : a));

/**
 * Processing as a change to a channel, fitted to what it can do first (`notes`: what changed).
 * The bands fill the six slots lowest first; spare slots go back to flat. Gate and compressor
 * come only when the processing has them (an EQ-only preset leaves them alone).
 */
export function processingForChannel(
  ch: Channel,
  p: Processing,
): { patch: Partial<Pick<Channel, 'eq' | 'gate' | 'comp'>>; notes: FitNote[] } {
  const { processing, notes } = fitProcessing(p, ONDA_CAPS);
  const low = processing.filters.find((f) => f.kind === 'lowCut' && f.on);
  const high = processing.filters.find((f) => f.kind === 'highCut' && f.on);
  const bands = processing.filters
    .filter((f) => f.kind !== 'lowCut' && f.kind !== 'highCut')
    .slice(0, EQ_BAND_COUNT)
    .sort((a, b) => a.hz - b.hz);
  const slots: EqBand[] = Array.from({ length: EQ_BAND_COUNT }, (_, i) => {
    const f = bands[i];
    const flat = EQ_DEFAULT_BANDS[i] ?? EQ_DEFAULT_BANDS[0];
    return f
      ? { type: TO_BAND[f.kind] ?? 'bell', on: f.on, hz: f.hz, db: f.db, q: f.q }
      : { ...(flat as EqBand) };
  });
  const patch: Partial<Pick<Channel, 'eq' | 'gate' | 'comp'>> = {
    eq: {
      ...ch.eq,
      on: processing.eqOn,
      lowCut: !!low,
      ...(low ? { lowCutHz: low.hz, lowCutSlope: nearestSlope(low.slope) } : {}),
      highCut: !!high,
      ...(high ? { highCutHz: high.hz, highCutSlope: nearestSlope(high.slope) } : {}),
      bands: slots,
    },
  };
  if (processing.gate) patch.gate = { ...processing.gate };
  if (processing.comp) patch.comp = { ...processing.comp };
  return { patch, notes };
}
