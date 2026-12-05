import { describe, expect, it } from 'vitest';
import { compressorMakeup } from './compressorMakeup';
import { softClipShape } from './softClip';

const db = (g: number) => Math.round(20 * Math.log10(g) * 100) / 100;

describe("the compressor node's own make-up", () => {
  it("matches what Chromium's node measured (a quiet tone, offline render)", () => {
    expect(db(compressorMakeup(-24, 4, 6))).toBe(9.65);
    expect(db(compressorMakeup(-24, 4, 0))).toBe(10.8);
    expect(db(compressorMakeup(-18, 3, 10))).toBe(5.28);
    expect(db(compressorMakeup(-30, 8, 6))).toBe(14.56);
    expect(db(compressorMakeup(-12, 2, 3))).toBe(3.19);
    expect(db(compressorMakeup(-1, 20, 0))).toBe(0.57);
    expect(db(compressorMakeup(-6, 20, 0))).toBe(3.42);
  });

  it('is nothing when the node compresses nothing', () => {
    expect(compressorMakeup(0, 20, 0)).toBe(1);
    expect(compressorMakeup(-24, 1, 6)).toBe(1);
  });
});

describe('the soft clip', () => {
  it('leaves everything under -1 dBFS alone and never passes full scale', () => {
    expect(softClipShape(0.5)).toBe(0.5);
    expect(softClipShape(-0.8)).toBe(-0.8);
    expect(softClipShape(1)).toBeLessThan(1);
    expect(softClipShape(3)).toBeLessThanOrEqual(1);
    expect(softClipShape(-3)).toBeGreaterThanOrEqual(-1);
    expect(softClipShape(0.95)).toBeGreaterThan(softClipShape(0.92));
  });
});
