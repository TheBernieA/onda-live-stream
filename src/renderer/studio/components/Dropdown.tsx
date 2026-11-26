import type { ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../lib/cn';
import { Popover } from './Popover';

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
  /** Shown at the end of the option (a badge). */
  trailing?: ReactNode;
}

interface DropdownProps<T extends string> {
  label: string;
  value: T;
  options: readonly DropdownOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}

/** A select in the studio's style: the chosen option, and a list with hints and badges. */
export function Dropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: DropdownProps<T>) {
  const current = options.find((o) => o.value === value);
  return (
    <Popover
      align="end"
      className="w-80"
      // The width goes on the wrapper, so a dropdown can fill (or shrink in) a row.
      anchorClassName={className ?? 'w-72'}
      trigger={({ toggle, open }) => (
        <button
          type="button"
          aria-label={label}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={toggle}
          className={cn(
            'flex h-9 w-full items-center gap-2 rounded-[10px] border bg-bg/70 pr-2.5 pl-3 text-left text-[13px] transition',
            open
              ? 'border-accent/60 ring-3 ring-accent/15'
              : 'border-line hover:border-line-strong',
          )}
        >
          <span className="min-w-0 flex-1 truncate font-medium">{current?.label ?? value}</span>
          {current?.trailing}
          <ChevronDown
            size={14}
            className={cn('text-ink-3 transition-transform', open && 'rotate-180')}
          />
        </button>
      )}
    >
      {(close) => (
        <ul role="listbox" aria-label={label}>
          {options.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                disabled={o.disabled}
                onClick={() => {
                  onChange(o.value);
                  close();
                }}
                className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition hover:bg-white/[0.06] disabled:pointer-events-none disabled:opacity-40"
              >
                <span className="grid size-4 place-items-center text-accent">
                  {o.value === value && <Check size={14} strokeWidth={2.5} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px]">{o.label}</span>
                  {o.hint && (
                    <span className="block truncate text-[11.5px] text-ink-3">{o.hint}</span>
                  )}
                </span>
                {o.trailing}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}
