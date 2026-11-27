/**
 * Fader law and level formatting for the mixer. A fader runs from silence (bottom) through
 * unity (0 dB, about three quarters up) to +10 dB, with finer steps near the top where voices sit.
 */

const FADER_MIN_DB = -60;
const FADER_MAX_DB = 10;
const SPAN = FADER_MAX_DB - FADER_MIN_DB;

/** Fader position (0–1) for a level in dB. -Infinity (or anything at or below the floor) is 0. */
export function dbToFader(db: number): number {
  if (!Number.isFinite(db) || db <= FADER_MIN_DB) return 0;
  const t = (Math.min(db, FADER_MAX_DB) - FADER_MIN_DB) / SPAN;
  return t * t;
}

/** Level in dB for a fader position (0–1). The very bottom is silence. */
export function faderToDb(pos: number): number {
  if (pos <= 0) return -Infinity;
  return FADER_MIN_DB + SPAN * Math.sqrt(Math.min(pos, 1));
}

/** "-∞", "0.0", "+3.5", "-12.0" */
export function formatDb(db: number): string {
  if (!Number.isFinite(db)) return '-∞';
  const r = Math.round(db * 10) / 10;
  return `${r > 0 ? '+' : ''}${r.toFixed(1)}`;
}

/** "C", "L 40", "R 100" for a pan value from -1 (left) to 1 (right). */
export function formatPan(pan: number): string {
  const p = Math.round(pan * 100);
  if (p === 0) return 'C';
  return `${p < 0 ? 'L' : 'R'} ${Math.abs(p)}`;
}

/** dB to a linear gain; null (a fader all the way down) is silence. */
/** The meters' colours along the fader's scale: green, amber from −12 dB, red from −3 dB. */
export const METER_GRADIENT = `linear-gradient(to right, var(--color-ok) 0%, var(--color-ok) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-3) * 100}%, var(--color-live) ${dbToFader(-3) * 100}%)`;

export const dbToGain = (db: number | null): number => (db === null ? 0 : 10 ** (db / 20));
