import { useId } from 'react';
import { cn } from '../lib/cn';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** How the value is shown beside the label. */
  format?: (value: number) => string;
  disabled?: boolean;
  className?: string;
}

/** A labelled horizontal slider; the filled part of the track follows the value. */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = String,
  disabled,
  className,
}: SliderProps) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={cn('flex flex-col gap-1.5', disabled && 'opacity-40', className)}>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-xs text-ink-2">
          {label}
        </label>
        <span className="font-mono text-[11px] text-ink-3 tabular-nums">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          background: `linear-gradient(to right, var(--accent) ${pct}%, rgb(255 255 255 / 0.08) ${pct}%)`,
        }}
        className="no-drag h-1 w-full cursor-pointer appearance-none rounded-full [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_3px_rgb(0_0_0_/_0.35)] [&::-webkit-slider-thumb]:transition-transform hover:[&::-webkit-slider-thumb]:scale-110"
      />
    </div>
  );
}
