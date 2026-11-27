import { describe, expect, it } from 'vitest';
import { bandLevels, smoothLevels, wavePoints } from './visualizer';

describe('audio visualizer', () => {
  it('turns the spectrum into levels, bass on the left', () => {
    const freq = new Uint8Array(1024);
    // A loud tone around 100 Hz (48 kHz, 1024 bins: ~23 Hz a bin).
    freq[4] = 255;
    const levels = bandLevels(freq, 48_000, 24);
    expect(levels).toHaveLength(24);
    const loudest = levels.indexOf(Math.max(...levels));
    expect(loudest).toBeLessThan(6);
    expect(levels.at(-1)).toBe(0);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
  });

  it('is silent for silence, and lifts quiet sound with gain', () => {
    expect(bandLevels(new Uint8Array(512), 48_000, 8).every((v) => v === 0)).toBe(true);
    const quiet = new Uint8Array(512).fill(60);
    expect(bandLevels(quiet, 48_000, 8, 2)[0]).toBeGreaterThan(bandLevels(quiet, 48_000, 8)[0]!);
  });

  it('rises quickly and falls slowly', () => {
    const up = smoothLevels([0], [1]);
    expect(up[0]).toBeGreaterThan(0.5);
    const down = smoothLevels([1], [0]);
    expect(down[0]).toBeGreaterThan(0.8);
    expect(smoothLevels([1, 1], [0.2])).toEqual([0.2]);
  });

  it('keeps the waveform’s peaks when it has fewer points', () => {
    const time = new Uint8Array(256).fill(128);
    time[10] = 255;
    time[200] = 0;
    const pts = wavePoints(time, 8);
    expect(pts).toHaveLength(8);
    expect(Math.max(...pts)).toBeCloseTo(127 / 128, 2);
    expect(Math.min(...pts)).toBe(-1);
  });
});
