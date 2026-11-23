/**
 * How meters read and fall. Peaks are measured per block of samples; the shown level falls at a
 * fixed rate in dB per second (the "decay"), so short peaks stay readable.
 */

export type PeakType = 'sample' | 'true';
export type DecayRate = 'fast' | 'medium' | 'slow';

/**
 * Fall rates in dB/s: Fast drops 40 dB in 1.7 s; Medium is an IEC Type I PPM (20 dB in 1.7 s);
 * Slow an IEC Type II PPM (24 dB in 2.8 s).
 */
export const DECAY_DB_PER_SEC: Record<DecayRate, number> = {
  fast: 40 / 1.7,
  medium: 20 / 1.7,
  slow: 24 / 2.8,
};

const toDb = (amp: number): number => (amp > 0 ? 20 * Math.log10(amp) : -Infinity);

/** Catmull-Rom between b and c (a before b, d after c) at t in 0–1. */
function between(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3)
  );
}

/**
 * The peak of a block in dBFS. 'sample' is the largest sample. 'true' also looks between
 * samples (4× oversampled by interpolation), where a peak can be higher than any sample and clip
 * after encoding: an estimate of the true peak, as broadcast meters show.
 */
export function peakDb(samples: Float32Array, type: PeakType): number {
  let peak = 0;
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const v = Math.abs(samples[i] ?? 0);
    if (v > peak) peak = v;
  }
  if (type === 'true' && n > 1) {
    for (let i = 0; i < n - 1; i++) {
      const a = samples[Math.max(0, i - 1)] ?? 0;
      const b = samples[i] ?? 0;
      const c = samples[i + 1] ?? 0;
      const d = samples[Math.min(n - 1, i + 2)] ?? 0;
      for (const t of [0.25, 0.5, 0.75]) {
        const v = Math.abs(between(a, b, c, d, t));
        if (v > peak) peak = v;
      }
    }
  }
  return toDb(peak);
}

/** What the meter shows next: the new peak if it's higher, else the last level fallen by `dtSec`. */
export function decayed(shownDb: number, peak: number, dtSec: number, rate: DecayRate): number {
  const fallen = shownDb - DECAY_DB_PER_SEC[rate] * dtSec;
  return Math.max(peak, fallen);
}
