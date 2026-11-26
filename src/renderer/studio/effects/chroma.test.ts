import { describe, expect, it } from 'vitest';
import { chromaAlpha, despill, hexToRgb, type Rgb } from './chroma';
import { DEFAULT_EFFECT } from './effect';

const green = hexToRgb('#00b140');
const { similarity, smoothness } = DEFAULT_EFFECT;
const alpha = (px: Rgb) => chromaAlpha(px, green, similarity, smoothness);

describe('chroma key', () => {
  it('keys out the screen, in light and in shadow', () => {
    expect(alpha(green)).toBe(0);
    expect(alpha(hexToRgb('#33d46a'))).toBe(0); // lit
    expect(alpha(hexToRgb('#006a26'))).toBe(0); // shadow
  });

  it('keeps skin, hair, clothes and white', () => {
    for (const c of ['#e0ac69', '#8d5524', '#2b1d14', '#ffffff', '#1f2937', '#c81e1e', '#1d4ed8'])
      expect(alpha(hexToRgb(c))).toBe(1);
  });

  it('softens the edge between the two', () => {
    const between = alpha([0.25, 0.55, 0.3]);
    expect(between).toBeGreaterThan(0);
    expect(between).toBeLessThan(1);
  });

  it('a blue screen keys blue, not green', () => {
    const blue = hexToRgb('#0047bb');
    expect(chromaAlpha(blue, blue, similarity, smoothness)).toBe(0);
    expect(chromaAlpha(green, blue, similarity, smoothness)).toBe(1);
  });
});

describe('despill', () => {
  it('takes the green cast off a subject without changing its brightness', () => {
    const tinted: Rgb = [0.75, 0.85, 0.6]; // skin under green light
    const out = despill(tinted, green, 1);
    expect(out[1]).toBeLessThan(tinted[1]);
    const luma = (c: readonly number[]) =>
      0.299 * (c[0] ?? 0) + 0.587 * (c[1] ?? 0) + 0.114 * (c[2] ?? 0);
    expect(luma(out)).toBeCloseTo(luma(tinted), 3);
  });

  it('leaves colours away from the key alone', () => {
    const red: Rgb = [0.8, 0.1, 0.1];
    const out = despill(red, green, 1);
    out.forEach((c, i) => expect(c).toBeCloseTo(red[i] ?? 0, 3));
  });

  it('does nothing at zero', () => {
    const px: Rgb = [0.3, 0.7, 0.4];
    despill(px, green, 0).forEach((c, i) => expect(c).toBeCloseTo(px[i] ?? 0, 5));
  });
});
