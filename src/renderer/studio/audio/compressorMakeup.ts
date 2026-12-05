/**
 * The make-up gain Chromium's DynamicsCompressorNode adds by itself (the Web Audio spec's
 * "makeup gain": (1 / curve(1.0)) ^ 0.6). Nothing asks for it: with the strip's usual settings
 * (−24 dB, 4:1, 6 dB knee) turning the compressor on made the channel ~10 dB louder, and the
 * master limiter pushed peaks past its own ceiling. The strip and the limiter divide it out.
 *
 * A port of Chromium's static curve (DynamicsCompressorKernel: knee in the linear domain, its
 * sharpness `k` found so the curve's slope at the knee's end is 1/ratio). Pure.
 */

const dbToLin = (db: number): number => Math.pow(10, db / 20);
const linToDb = (x: number): number => (x > 0 ? 20 * Math.log10(x) : -1000);

/** The gain (linear) the node adds at these settings; 1 when it compresses nothing. */
export function compressorMakeup(thresholdDb: number, ratio: number, kneeDb: number): number {
  if (ratio <= 1 || thresholdDb >= 0) return 1;
  const linThreshold = dbToLin(thresholdDb);
  const slope = 1 / ratio;
  const kneeCurve = (x: number, k: number): number =>
    x < linThreshold ? x : linThreshold + (1 - Math.exp(-k * (x - linThreshold))) / k;
  const slopeAt = (x: number, k: number): number => {
    if (x < linThreshold) return 1;
    const x2 = x * 1.001;
    return (linToDb(kneeCurve(x2, k)) - linToDb(kneeCurve(x, k))) / (linToDb(x2) - linToDb(x));
  };
  // Chromium's search for the knee's sharpness (15 steps of a geometric bisection).
  const kneeEnd = dbToLin(thresholdDb + kneeDb);
  let minK = 0.1;
  let maxK = 10_000;
  let k = 5;
  for (let i = 0; i < 15; i++) {
    if (slopeAt(kneeEnd, k) < slope) maxK = k;
    else minK = k;
    k = Math.sqrt(minK * maxK);
  }
  const kneeEndDb = linToDb(kneeEnd);
  const yKneeEndDb = linToDb(kneeCurve(kneeEnd, k));
  // The curve at full scale (1.0, 0 dB).
  const full = 1 < kneeEnd ? kneeCurve(1, k) : dbToLin(yKneeEndDb + slope * (0 - kneeEndDb));
  return Math.pow(1 / full, 0.6);
}
