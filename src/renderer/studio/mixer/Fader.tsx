import { useRef, type KeyboardEvent } from 'react';
import { dbToFader, faderToDb, formatDb } from '../audio/levels';
import { cn } from '../lib/cn';
import { useDrag } from '../lib/useDrag';
import { StereoMeter } from './Meter';

/** Fine steps (dB) for the keyboard and the wheel. */
const STEP_DB = 0.5;
const UNITY = dbToFader(0);

interface FaderProps {
  label: string;
  /** Level in dB; null is all the way down. */
  db: number | null;
  onChange: (db: number | null) => void;
  /** Whose level the meter in the track shows (a channel id, or 'master'). */
  meter: string;
  /** Locked: shows the level, takes no changes. */
  disabled?: boolean;
}

/**
 * A horizontal fader over its channel's meter: drag the cap, scroll to nudge, arrow keys for
 * half-dB steps (shift: 3 dB), double-click or Home for unity (0 dB, marked on the track).
 */
export function Fader({ label, db, onChange, meter, disabled = false }: FaderProps) {
  const track = useRef<HTMLDivElement>(null);
  const startPos = useRef(0);
  const pos = dbToFader(db ?? -Infinity);

  const set = (p: number): void => {
    const next = faderToDb(Math.min(1, Math.max(0, p)));
    onChange(Number.isFinite(next) ? Math.round(next * 10) / 10 : null);
  };
  const nudge = (deltaDb: number): void => {
    const next = Math.min(10, (db ?? -60) + deltaDb);
    onChange(next <= -60 ? null : Math.round(next * 10) / 10);
  };
  const onPointerDown = useDrag(
    (dx) => set(startPos.current + dx / (track.current?.clientWidth ?? 1)),
    (e) => {
      // A press on the track jumps there; a press on the cap just grabs it.
      const r = track.current?.getBoundingClientRect();
      const onCap = (e.target as HTMLElement).dataset.cap === 'true';
      startPos.current = r && !onCap ? (e.clientX - r.left) / r.width : pos;
      if (!onCap) set(startPos.current);
    },
  );
  const onKeyDown = (e: KeyboardEvent): void => {
    if (disabled) return;
    const step = e.shiftKey ? STEP_DB * 6 : STEP_DB;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') nudge(step);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') nudge(-step);
    else if (e.key === 'Home') onChange(0);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-disabled={disabled || undefined}
      aria-valuemin={-60}
      aria-valuemax={10}
      aria-valuenow={db ?? -60}
      aria-valuetext={`${formatDb(db ?? -Infinity)} dB`}
      onPointerDown={disabled ? undefined : onPointerDown}
      onDoubleClick={disabled ? undefined : () => onChange(0)}
      onKeyDown={onKeyDown}
      onWheel={disabled ? undefined : (e) => nudge(e.deltaY < 0 ? STEP_DB : -STEP_DB)}
      className={cn(
        'relative h-6 min-w-14 flex-1 touch-none rounded-md outline-none',
        disabled ? 'cursor-not-allowed' : 'cursor-ew-resize',
      )}
    >
      {/* The meter sits in the track, on the fader's scale. */}
      <div className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2">
        <StereoMeter tap={meter} />
      </div>
      <span
        className="absolute top-0.5 bottom-0.5 w-px bg-white/25"
        style={{ left: `${UNITY * 100}%` }}
        aria-hidden
      />
      <span
        data-cap="true"
        className={cn(
          'absolute top-1/2 h-5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[4px] border border-white/30 bg-linear-to-b from-[#f1f1f5] to-[#b9b9c4] shadow-[0_2px_6px_rgb(0_0_0_/_0.6)]',
          disabled && 'opacity-40',
        )}
        style={{ left: `${pos * 100}%` }}
      />
    </div>
  );
}
