import { describe, expect, it } from 'vitest';
import { decayed, DECAY_DB_PER_SEC, peakDb } from './meterBallistics';

describe('meter ballistics', () => {
  it('reads the sample peak in dBFS', () => {
    expect(peakDb(new Float32Array([0, 0.5, -1, 0.25]), 'sample')).toBeCloseTo(0);
    expect(peakDb(new Float32Array([0.5, -0.5]), 'sample')).toBeCloseTo(-6.02, 1);
    expect(peakDb(new Float32Array(64), 'sample')).toBe(-Infinity);
  });

  it('finds peaks between samples that sample peak misses', () => {
    // A sine at a quarter of the sample rate, sampled 45° off its crests: every sample is at
    // 0.707, but the wave itself reaches 1.
    const s = new Float32Array(64).map((_, i) => Math.sin(Math.PI / 4 + (i * Math.PI) / 2));
    const sample = peakDb(s, 'sample');
    const truePeak = peakDb(s, 'true');
    expect(sample).toBeCloseTo(-3.01, 1);
    expect(truePeak).toBeGreaterThan(sample + 1.5);
    expect(truePeak).toBeLessThanOrEqual(0.5);
  });

  it('falls at the chosen rate and jumps up at once', () => {
    expect(decayed(-10, -60, 1, 'medium')).toBeCloseTo(-10 - DECAY_DB_PER_SEC.medium);
    expect(decayed(-10, -60, 0.1, 'fast')).toBeCloseTo(-10 - 40 / 17);
    expect(decayed(-30, -6, 0.016, 'slow')).toBe(-6);
    expect(DECAY_DB_PER_SEC.fast).toBeGreaterThan(DECAY_DB_PER_SEC.medium);
    expect(DECAY_DB_PER_SEC.medium).toBeGreaterThan(DECAY_DB_PER_SEC.slow);
  });
});
