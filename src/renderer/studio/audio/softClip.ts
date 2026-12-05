/**
 * A WaveShaper curve that leaves everything under -1 dBFS untouched and rounds what's above it
 * off towards full scale, never past it: the stream's last stage, so a peak the limiter lets
 * through (its 3 ms attack) bends instead of hitting the tap's hard clip. Pure.
 */
const KNEE = 10 ** (-1 / 20); // -1 dBFS

export function softClipShape(x: number): number {
  const a = Math.abs(x);
  if (a <= KNEE) return x;
  const room = 1 - KNEE;
  return Math.sign(x) * (KNEE + room * Math.tanh((a - KNEE) / room));
}

/** The curve over -1…1 (the shaper holds anything beyond at its ends). */
export function softClipCurve(points = 4097): Float32Array<ArrayBuffer> {
  const c = new Float32Array(points);
  for (let i = 0; i < points; i++) c[i] = softClipShape((i / (points - 1)) * 2 - 1);
  return c;
}
