import { useEffect, type RefObject } from 'react';
import { hasEnded, positionAt, type Playback } from './playback';

/** Seeking only when this far off: a playing element keeps its own smooth time otherwise. */
const DRIFT_S = 0.3;

/**
 * Puts a <video> or <audio> where its shared playback says (media/playback.ts): seeks when it's
 * off, plays or pauses to match. Also call it on loadedmetadata (a seek before the media's
 * length is known doesn't stick).
 */
export function followPlayback(
  m: HTMLMediaElement,
  playback: Playback,
  loop: boolean,
  drift = DRIFT_S,
): void {
  const now = Date.now();
  const duration = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : null;
  const t = positionAt(playback, now, duration, loop);
  if (offBy(m.currentTime, t, loop ? duration : null) > drift) m.currentTime = t;
  if (playback.playing && !hasEnded(playback, now, duration, loop)) {
    if (m.paused) void m.play().catch(() => undefined);
  } else if (!m.paused) m.pause();
}

/** How far apart two times are; round a loop, 39.9 s and 0.1 s of a 40 s loop are 0.2 s apart. */
export function offBy(a: number, b: number, loopLength: number | null): number {
  const d = Math.abs(a - b);
  return loopLength ? Math.min(d, loopLength - (d % loopLength)) : d;
}

/** Re-checked this often: a player that stalled, fell behind or paused by itself comes back. */
const CHECK_MS = 1000;
/** Drift tolerated on the regular check (a seek is a visible jump; small drift isn't). */
const CHECK_DRIFT_S = 0.5;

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
      if (el.current) followPlayback(el.current, playback, loop, CHECK_DRIFT_S);
    }, CHECK_MS);
    return () => clearInterval(id);
  }, [el, playback, loop]);
}
