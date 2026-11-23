import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

interface TabsProps<T extends string> {
  label: string;
  value: T;
  tabs: readonly { value: T; label: string; trailing?: ReactNode }[];
  onChange: (value: T) => void;
}

/** Underlined tabs for switching pages inside a settings section. */
export function Tabs<T extends string>({ label, value, tabs, onChange }: TabsProps<T>) {
  return (
    <div role="tablist" aria-label={label} className="mb-5 flex gap-1 border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={t.value === value}
          onClick={() => onChange(t.value)}
          className={cn(
            'relative flex h-10 items-center gap-2 px-3 text-[13px] font-medium transition',
            t.value === value ? 'text-ink' : 'text-ink-3 hover:text-ink',
          )}
        >
          {t.label}
          {t.trailing}
          {t.value === value && (
            <span className="accent-gradient absolute inset-x-2 -bottom-px h-0.5 rounded-full" />
          )}
        </button>
      ))}
    </div>
  );
}
