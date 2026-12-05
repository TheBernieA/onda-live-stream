/**
 * Where a video or track is, without a clock running anywhere: it was at `position` seconds at
 * wall-clock time `at` (ms), and moves on in real time while `playing`. The studio changes it
 * (play, pause, seek); every window playing the same media (the Live monitor, the stream
 * window) works out the same moment from it, so pausing in the studio pauses the stream too.
 * Pure: the stores and players use these.
 */

export interface Playback {
  playing: boolean;
  /** Seconds into the media at `at`. */
  position: number;
  /** Wall-clock time (ms since 1970) the position was taken at. */
  at: number;
}

/** Playing from the start, from now. */
export const startedAt = (now: number): Playback => ({ playing: true, position: 0, at: now });

/**
 * Seconds into the media now. A loop wraps round its length; otherwise it stops at the end.
 * Without a known length it just counts on.
 */
export function positionAt(
  p: Playback,
  now: number,
  duration: number | null,
  loop: boolean,
): number {
  const t = Math.max(0, p.playing ? p.position + (now - p.at) / 1000 : p.position);
  if (!duration || !Number.isFinite(duration) || duration <= 0) return t;
  return loop ? t % duration : Math.min(t, duration);
}

/** Has a media that doesn't loop played to its end? */
export const hasEnded = (
  p: Playback,
  now: number,
  duration: number | null,
  loop: boolean,
): boolean =>
  !loop &&
  !!duration &&
  Number.isFinite(duration) &&
  positionAt(p, now, duration, loop) >= duration - 0.05;

/** Stop where it is now. */
export function pause(p: Playback, now: number, duration: number | null, loop: boolean): Playback {
  return { playing: false, position: positionAt(p, now, duration, loop), at: now };
}

/** Carry on from where it is (from the start if it had played to its end). */
export function resume(p: Playback, now: number, duration: number | null, loop: boolean): Playback {
  const at = positionAt(p, now, duration, loop);
  return {
    playing: true,
    position: hasEnded(p, now, duration, loop) ? 0 : at,
    at: now,
  };
}

/** Jump to `seconds`, still playing or paused as it was. */
export function seek(p: Playback, seconds: number, now: number, duration: number | null): Playback {
  const max = duration && Number.isFinite(duration) ? duration : Infinity;
  return { playing: p.playing, position: Math.min(Math.max(0, seconds), max), at: now };
}

/** "1:05", "12:40", "1:02:03". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
