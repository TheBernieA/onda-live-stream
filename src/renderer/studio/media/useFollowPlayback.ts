import { useEffect, type RefObject } from 'react';
import { hasEnded, positionAt, type Playback } from './playback';

/** A change (play, pause, seek from the controls): seek when further off than this. */
const CHANGE_S = 0.3;
/** The regular check: drift under this is eased away by playing a touch faster or slower… */
const EASE_S = 1.5;
/** …at most this much off normal speed (pitch is kept), and nothing under this drift. */
const MAX_RATE = 0.05;
const IN_STEP_S = 0.04;

/**
 * How far `want` is ahead of `at` (s; negative: behind). Round a loop it goes the short way:
 * 0.1 s is 0.2 s ahead of 39.9 s in a 40 s loop.
 */
export function aheadBy(at: number, want: number, loopLength: number | null): number {
  let d = want - at;
  if (loopLength) {
    d = ((d % loopLength) + loopLength) % loopLength;
    if (d > loopLength / 2) d -= loopLength;
  }
  return d;
}

/** How far apart two times are (round a loop, the short way). */
export const offBy = (a: number, b: number, loopLength: number | null): number =>
  Math.abs(aheadBy(a, b, loopLength));

/** The speed that closes `ahead` seconds gently (about a tenth of it per second, capped). */
export function catchUpRate(ahead: number): number {
  if (Math.abs(ahead) < IN_STEP_S) return 1;
  return 1 + Math.max(-MAX_RATE, Math.min(MAX_RATE, ahead / 10));
}

/**
 * Puts a <video> or <audio> where its shared playback says (media/playback.ts), and plays or
 * pauses it to match. `change`: the playback just changed (or the media just loaded), so a
 * jump is expected: seek when it's off. `check`: the regular look; a seek is a visible jump and
 * an audible click, so small drift (a loop's seam, a slow start, a seek that took a while) is
 * eased away with the playback speed, and only a big one seeks. A player still seeking or
 * waiting for data is left to it.
 */
export function followPlayback(
  m: HTMLMediaElement,
  playback: Playback,
  loop: boolean,
  how: 'change' | 'check' = 'change',
): void {
  const now = Date.now();
  const duration = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : null;
  const t = positionAt(playback, now, duration, loop);
  const ended = hasEnded(playback, now, duration, loop);
  const playing = playback.playing && !ended;
  const ahead = aheadBy(m.currentTime, t, loop ? duration : null);
  if (how === 'change') {
    if (Math.abs(ahead) > CHANGE_S) m.currentTime = t;
    m.playbackRate = 1;
  } else if (!m.seeking && m.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
    if (Math.abs(ahead) > EASE_S) {
      m.currentTime = t;
      m.playbackRate = 1;
    } else m.playbackRate = playing ? catchUpRate(ahead) : 1;
  }
  if (playing) {
    if (m.paused) void m.play().catch(() => undefined);
  } else if (!m.paused) m.pause();
}

/** Re-checked this often: a player that stalled, drifted or paused by itself comes back. */
const CHECK_MS = 1000;

/**
 * Keeps the element following its playback: at once on every change, then once a second.
 * No playback: the element is left alone.
 */
export function useFollowPlayback(
  el: RefObject<HTMLMediaElement | null>,
  playback: Playback | undefined,
  loop: boolean,
): void {
  useEffect(() => {
    if (!playback) return;
    if (el.current) followPlayback(el.current, playback, loop);
    const id = setInterval(() => {
      if (el.current) followPlayback(el.current, playback, loop, 'check');
    }, CHECK_MS);
    return () => clearInterval(id);
  }, [el, playback, loop]);
}
