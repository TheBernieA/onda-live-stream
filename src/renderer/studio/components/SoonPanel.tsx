import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { FEATURES, type FeatureId } from '../features';

/**
 * The body of a dock whose feature is on its way (the dock's header carries the badge): what it will do, and what to expect, so the
 * space is already useful as a promise rather than a blank.
 */
export function SoonPanel({ feature, children }: { feature: FeatureId; children?: ReactNode }) {
  const f = FEATURES[feature];
  const Icon = f.icon;
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="relative shrink-0 overflow-hidden rounded-xl border border-line bg-raised/60 p-4">
        <div className="accent-gradient absolute -top-10 -right-10 size-32 rounded-full opacity-15 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-line-strong bg-bg/60">
            <Icon size={17} />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold">{f.title}</div>
            <p className="mt-1 text-xs leading-relaxed text-ink-3">{f.description}</p>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

interface SoonItem {
  icon: LucideIcon;
  label: string;
}

/** What the feature will offer, as a grid of (not yet clickable) tiles. */
export function SoonGrid({ items }: { items: readonly SoonItem[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-1.5">
      {items.map(({ icon: Icon, label }) => (
        <li
          key={label}
          aria-disabled
          className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-bg/40 px-2 py-3 text-center text-[11.5px] text-ink-3"
        >
          <Icon size={17} className="text-ink-2" />
          {label}
        </li>
      ))}
    </ul>
  );
}
