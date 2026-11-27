import { Plus } from 'lucide-react';
import { cn } from '../lib/cn';

/** Colour dots to pick from, and one more for any colour (the system's colour picker). */
export function Swatches({
  value,
  options,
  fallback,
  emptyLabel,
  emptyFill = 'white',
  onChange,
}: {
  value: string;
  options: string[];
  fallback: string;
  emptyLabel: string;
  /** What the empty choice ('') looks like: the studio's accent, or white. */
  emptyFill?: 'accent' | 'white';
  onChange: (c: string) => void;
}) {
  const custom = value !== '' && !options.includes(value);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((c) => (
        <button
          key={c || 'default'}
          type="button"
          aria-label={c || emptyLabel}
          aria-pressed={value === c}
          data-tip={c || emptyLabel}
          onClick={() => onChange(c)}
          className={cn(
            'size-6 rounded-full ring-offset-2 ring-offset-panel transition',
            value === c ? 'ring-2 ring-ink' : 'ring-1 ring-white/15 hover:ring-white/40',
            !c && (emptyFill === 'accent' ? 'bg-accent' : 'bg-white'),
          )}
          style={c ? { background: c } : undefined}
        />
      ))}
      <label
        className={cn(
          'relative grid size-6 cursor-pointer place-items-center overflow-hidden rounded-full ring-offset-2 ring-offset-panel transition',
          custom ? 'ring-2 ring-ink' : 'ring-1 ring-white/15 hover:ring-white/40',
        )}
        data-tip="Any colour"
        style={{ background: custom ? value : 'var(--color-raised)' }}
      >
        {!custom && <Plus size={12} className="text-ink-2" />}
        <input
          type="color"
          value={value || fallback}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Any colour"
        />
      </label>
    </div>
  );
}
