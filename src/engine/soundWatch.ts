/** Quieter than this (about −50 dBFS) counts as no sound: room tone on a live mic is louder. */
const HEARD = 0.003;
/**
 * No sound for this long while live: the stream is silent, and the console says so. Long enough
 * that a pause in the service (a prayer, a desk gating its mics between songs) doesn't set it off.
 */
export const SILENT_MS = 15_000;

/**
 * Whether the stream has any sound, from the stream mix's meter (about 15 reports a second).
 * A stream that goes out with no sound looks fine from the booth; this is what notices.
 */
export class SoundWatch {
  private lastHeard = 0;
  private peak = 0;

  /** A new session: give it its first few seconds. */
  start(at: number): void {
    this.lastHeard = at;
    this.peak = 0;
  }

  /** The stream mix's peak (linear) just now. */
  hear(peak: number, at: number): void {
    if (peak >= HEARD) this.lastHeard = at;
    if (peak > this.peak) this.peak = peak;
  }

  silent(at: number): boolean {
    return at - this.lastHeard > SILENT_MS;
  }

  /** The loudest peak since last asked, in dBFS (for the health log), and start again. */
  takePeakDb(): number {
    const db = this.peak > 0 ? Math.round(20 * Math.log10(this.peak)) : -Infinity;
    this.peak = 0;
    return db;
  }
}

/**
 * The loudest sample in a batch of the stream's sound (32-bit float, interleaved), looking at
 * every `stride`th frame: enough to tell sound from silence without reading all of it.
 */
export function pcmPeak(chunk: Uint8Array, stride = 4): number {
  const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  const step = 8 * Math.max(1, stride); // a stereo frame is 8 bytes
  let peak = 0;
  for (let i = 0; i + 8 <= chunk.byteLength; i += step) {
    const l = Math.abs(view.getFloat32(i, true));
    const r = Math.abs(view.getFloat32(i + 4, true));
    if (l > peak) peak = l;
    if (r > peak) peak = r;
  }
  return peak;
}
