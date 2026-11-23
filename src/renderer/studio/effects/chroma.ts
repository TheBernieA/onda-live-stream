/**
 * Chroma key maths, in plain TypeScript so it can be tested; the GPU shader (shaders.ts) does
 * the same per pixel. Colours are 0–1. The key is compared in the CbCr plane (colour without
 * brightness), so shadows and highlights on the screen key out alike.
 */

export type Rgb = readonly [number, number, number];

/** The colour part of a colour (BT.601), each in about −0.5…0.5. */
export function cbcr([r, g, b]: Rgb): [number, number] {
  return [-0.168736 * r - 0.331264 * g + 0.5 * b, 0.5 * r - 0.418688 * g - 0.081312 * b];
}

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const smoothstep = (lo: number, hi: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - lo) / Math.max(hi - lo, 1e-6)));
  return t * t * (3 - 2 * t);
};

/**
 * The settings' 0–1 sliders in CbCr distances. Similarity 0.4 keys colours within about 0.16 of
 * the key; the softness adds a ramp above that.
 */
export const keyRange = (similarity: number, smoothness: number): [number, number] => {
  const lo = 0.02 + similarity * 0.35;
  return [lo, lo + 0.005 + smoothness * 0.3];
};

/** How opaque a pixel stays: 0 = screen, 1 = subject. */
export function chromaAlpha(px: Rgb, key: Rgb, similarity: number, smoothness: number): number {
  const [a, b] = cbcr(px);
  const [ka, kb] = cbcr(key);
  const [lo, hi] = keyRange(similarity, smoothness);
  return smoothstep(lo, hi, Math.hypot(a - ka, b - kb));
}

/** The pixel with the screen's colour cast taken off (by `amount`), brightness kept. */
export function despill(px: Rgb, key: Rgb, amount: number): [number, number, number] {
  const y = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2];
  let [u, v] = cbcr(px);
  const [ku, kv] = cbcr(key);
  const len = Math.hypot(ku, kv) || 1;
  const along = Math.max(0, (u * ku + v * kv) / len);
  u -= (ku / len) * along * amount;
  v -= (kv / len) * along * amount;
  return [y + 1.402 * v, y - 0.344136 * u - 0.714136 * v, y + 1.772 * u];
}
