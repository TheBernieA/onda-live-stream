import { useRef, type KeyboardEvent } from 'react';
import { dbToFader, faderToDb, formatDb } from '../audio/levels';
import { cn } from '../lib/cn';
import { useDrag } from '../lib/useDrag';

const TICKS = [10, 0, -10, -20, -40];
/** Fine steps (dB) for the keyboard and the wheel. */
const STEP_DB = 0.5;

interface FaderProps {
  label: string;
  /** Level in dB; null is all the way down. */
  db: number | null;
  onChange: (db: number | null) => void;
  disabled?: boolean;
}

/**
 * A vertical fader: drag the cap, scroll to nudge, arrow keys for half-dB steps, double-click
 * for unity (0 dB).
 */
export function Fader({ label, db, onChange, disabled }: FaderProps) {
  const track = useRef<HTMLDivElement>(null);
  const startPos = useRef(0);
  const pos = dbToFader(db ?? -Infinity);

  const set = (p: number): void => {
    const next = faderToDb(Math.min(1, Math.max(0, p)));
    onChange(Number.isFinite(next) ? Math.round(next * 10) / 10 : null);
  };
  const nudge = (deltaDb: number): void => {
    const from = db ?? -60;
    const next = Math.min(10, from + deltaDb);
    onChange(next <= -60 ? null : Math.round(next * 10) / 10);
  };
  const onPointerDown = useDrag(
    (_dx, dy) => {
      const h = track.current?.clientHeight ?? 1;
      set(startPos.current - dy / h);
    },
    () => {
      startPos.current = pos;
    },
  );
  const onKeyDown = (e: KeyboardEvent): void => {
    const step = e.shiftKey ? STEP_DB * 6 : STEP_DB;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') nudge(step);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') nudge(-step);
    else if (e.key === 'Home') onChange(0);
    else return;
    e.preventDefault();
  };

  return (
    <div className={cn('relative flex h-full w-7 justify-center', disabled && 'opacity-40')}>
      {/* dB scale */}
      <div className="pointer-events-none absolute inset-y-2 -left-3.5 w-3">
        {TICKS.map((t) => (
          <span
            key={t}
            className="absolute right-0 translate-y-1/2 font-mono text-[8.5px] leading-none text-ink-3"
            style={{ bottom: `${dbToFader(t) * 100}%` }}
          >
            {t > 0 ? `+${t}` : t}
          </span>
        ))}
      </div>
      <div
        ref={track}
        className="absolute inset-y-2 w-1 rounded-full bg-black/60 shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.06)]"
      >
        <div
          className="accent-gradient absolute bottom-0 w-full rounded-full opacity-70"
          style={{ height: `${pos * 100}%` }}
        />
      </div>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={-60}
        aria-valuemax={10}
        aria-valuenow={db ?? -60}
        aria-valuetext={`${formatDb(db ?? -Infinity)} dB`}
        onPointerDown={disabled ? undefined : onPointerDown}
        onDoubleClick={() => onChange(0)}
        onKeyDown={onKeyDown}
        onWheel={(e) => nudge(e.deltaY < 0 ? STEP_DB : -STEP_DB)}
        className="absolute inset-y-2 w-full cursor-ns-resize outline-none"
      >
        <span
          className="absolute left-1/2 h-4 w-6 -translate-x-1/2 translate-y-1/2 rounded-[5px] border border-white/25 bg-linear-to-b from-[#3a3a48] to-[#1d1d26] shadow-[0_4px_10px_rgb(0_0_0_/_0.6)] after:absolute after:inset-x-1 after:top-1/2 after:h-px after:bg-white/70"
          style={{ bottom: `${pos * 100}%` }}
        />
      </div>
    </div>
  );
}
