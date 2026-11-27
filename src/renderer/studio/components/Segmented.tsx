import { cn } from '../lib/cn';

interface SegmentedProps<T extends string | number> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  /** Stretch across its container, the options sharing the width. */
  fill?: boolean;
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  size = 'md',
  fill = false,
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'no-drag rounded-[10px] border border-line bg-bg/60 p-0.5',
        fill ? 'flex' : 'inline-flex',
      )}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-lg font-medium transition duration-150',
            fill && 'flex-1',
            size === 'sm' ? 'h-6 px-2 text-[11px]' : 'h-7 px-3 text-xs',
            o.value === value
              ? 'bg-raised text-ink shadow-[0_1px_0_rgb(255_255_255_/_0.06)_inset,0_2px_8px_rgb(0_0_0_/_0.4)]'
              : 'text-ink-3 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
