/**
 * The audio visualizer's maths (pure, tested): the sound's spectrum as a row of levels for bars,
 * its waveform as points for a line, and the smoothing that makes both move like a meter
 * (quick up, slow down) rather than flicker.
 */

import type { VisualizerSceneItem } from '../scenes/sceneItems';

/** The visualizer's look (what VisualizerView draws). */
export type VisualizerLook = Pick<
  VisualizerSceneItem,
  'source' | 'style' | 'color' | 'bars' | 'sensitivity'
>;

export const VIS_STYLES = ['bars', 'mirror', 'wave', 'circle'] as const;
export type VisStyle = (typeof VIS_STYLES)[number];

export const VIS_LABEL: Record<VisStyle, string> = {
  bars: 'Bars',
  mirror: 'Mirrored',
  wave: 'Wave',
  circle: 'Circle',
};

export const VIS_HINT: Record<VisStyle, string> = {
  bars: 'A row of bars rising from the bottom',
  mirror: 'Bars that grow up and down from the middle',
  wave: 'A line that follows the sound’s shape',
  circle: 'Bars around a ring',
};

/** Height / width of each style's box. */
export const VIS_ASPECT: Record<VisStyle, number> = {
  bars: 0.28,
  mirror: 0.28,
  wave: 0.28,
  circle: 1,
};

/** What the visualizer follows: the master, or a mixer channel by id. */
export const MASTER = 'master';

/** The lowest and highest frequencies drawn (below and above carry little you can see). */
const MIN_HZ = 40;
const MAX_HZ = 16_000;

/**
 * The spectrum (an AnalyserNode's byte frequency data) as `count` levels from 0 to 1, in bands
 * spaced like hearing (each band a fixed fraction of an octave wide), so the bass doesn't take
 * a few bars and the treble the rest. `gain` lifts quiet sound (1 = as is).
 */
export function bandLevels(
  freq: ArrayLike<number>,
  sampleRate: number,
  count: number,
  gain = 1,
): number[] {
  const bins = freq.length;
  if (bins === 0 || count <= 0) return [];
  const hzPerBin = sampleRate / 2 / bins;
  const top = Math.min(MAX_HZ, sampleRate / 2);
  const ratio = top / MIN_HZ;
  const out: number[] = [];
  for (let b = 0; b < count; b++) {
    const lo = MIN_HZ * ratio ** (b / count);
    const hi = MIN_HZ * ratio ** ((b + 1) / count);
    let from = Math.floor(lo / hzPerBin);
    let to = Math.max(from + 1, Math.ceil(hi / hzPerBin));
    from = Math.min(bins - 1, from);
    to = Math.min(bins, to);
    let peak = 0;
    for (let i = from; i < to; i++) peak = Math.max(peak, freq[i] ?? 0);
    // Higher bands carry less energy: tilt them up a little so the row looks even.
    const tilt = 1 + (0.35 * b) / Math.max(1, count - 1);
    out.push(Math.min(1, ((peak / 255) * gain * tilt) ** 1.4));
  }
  return out;
}

/**
 * Levels that rise quickly and fall slowly, like a meter (`prev` from the last frame; a new
 * count starts fresh).
 */
export function smoothLevels(prev: readonly number[], next: readonly number[]): number[] {
  if (prev.length !== next.length) return [...next];
  return next.map((v, i) => {
    const p = prev[i] ?? 0;
    return v > p ? p + (v - p) * 0.6 : p + (v - p) * 0.14;
  });
}

/**
 * The waveform (byte time-domain data, 128 = silence) as `count` points from -1 to 1, each the
 * strongest swing in its stretch, so the line keeps its peaks when drawn with few points.
 */
export function wavePoints(time: ArrayLike<number>, count: number, gain = 1): number[] {
  const n = time.length;
  if (n === 0 || count <= 0) return [];
  const out: number[] = [];
  for (let p = 0; p < count; p++) {
    const from = Math.floor((p * n) / count);
    const to = Math.max(from + 1, Math.floor(((p + 1) * n) / count));
    let swing = 0;
    for (let i = from; i < to; i++) {
      const v = ((time[i] ?? 128) - 128) / 128;
      if (Math.abs(v) > Math.abs(swing)) swing = v;
    }
    out.push(Math.max(-1, Math.min(1, swing * gain)));
  }
  return out;
}
