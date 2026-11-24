/**
 * Keeping a CPU-pipeline stream within what the upload carries. ffmpeg's bitrate is fixed when
 * it starts (the GPU pipeline changes it on the fly: bitrate.ts), so here the answer to a
 * falling-behind stream is a restart: at a lower bitrate while there's room to go lower, or at
 * the same one to throw a backlog away. A restart is a short break for viewers, so it happens
 * only after the stream has been behind for a while, never often, and it never climbs back up
 * on its own (each climb would be another break); the next session starts at full rate.
 *
 * Fed with how far behind live the stream leaves this computer: the sound clock's elapsed time
 * minus ffmpeg's stream time. When the upload stalls, ffmpeg stops taking frames and its time
 * falls behind.
 */

/** Behind by more than this: the upload isn't keeping up. */
export const BEHIND_MS = 1500;
/** Back to live: behind by less than this. */
const CAUGHT_UP_MS = 600;
/** Behind for this long before acting (a blip passes by itself). */
const HOLD_MS = 6000;
/** At most one restart in this long. */
const GAP_MS = 30_000;
/** Each step down keeps this share of the bitrate. */
const STEP = 0.7;

export type GuardAction = { kind: 'lower'; kbps: number } | { kind: 'catchUp' } | null;

export class UploadGuard {
  private kbps: number;
  private behindSince: number | null = null;
  private lastAction = -Infinity;

  constructor(
    private readonly target: number,
    /** Never below this: under it a 1080p picture turns to mush (better: a smaller size). */
    readonly floor = Math.max(1500, Math.round(target * 0.35)),
  ) {
    this.kbps = target;
  }

  /** The bitrate the encoder should use. */
  get current(): number {
    return this.kbps;
  }

  /** Lowered as far as it goes and still behind: the upload is too slow for this size. */
  get atFloor(): boolean {
    return this.kbps <= this.floor;
  }

  /** The encoder restarted (for any reason): its backlog is gone, start watching afresh. */
  restarted(at: number): void {
    this.behindSince = null;
    this.lastAction = Math.max(this.lastAction, at);
  }

  next(delayMs: number, at: number): GuardAction {
    if (delayMs < CAUGHT_UP_MS) {
      this.behindSince = null;
      return null;
    }
    if (delayMs < BEHIND_MS) return null;
    this.behindSince ??= at;
    if (at - this.behindSince < HOLD_MS || at - this.lastAction < GAP_MS) return null;
    this.lastAction = at;
    this.behindSince = null;
    if (this.kbps > this.floor) {
      this.kbps = Math.max(this.floor, Math.round(this.kbps * STEP));
      return { kind: 'lower', kbps: this.kbps };
    }
    return { kind: 'catchUp' };
  }
}
