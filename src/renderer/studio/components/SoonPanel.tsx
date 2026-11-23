import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { FEATURES, type FeatureId } from '../features';

/**
 * The body of a dock whose feature is on its way (the dock's header carries the badge): one
 * compact line on what it will do, then a preview of how it will look.
 */
export function SoonPanel({ feature, children }: { feature: FeatureId; children?: ReactNode }) {
  const f = FEATURES[feature];
  const Icon = f.icon;
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex shrink-0 items-start gap-3 px-0.5">
        <span className="relative grid size-8 shrink-0 place-items-center rounded-[10px] border border-line-strong bg-raised shadow-(--edge)">
          <span className="accent-gradient absolute inset-0 rounded-[10px] opacity-[0.14]" />
          <Icon size={15} className="relative text-ink" />
        </span>
        <p className="line-clamp-3 text-[11.5px] leading-relaxed text-ink-3">{f.description}</p>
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
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1.5">
      {items.map(({ icon: Icon, label }) => (
        <li
          key={label}
          aria-disabled
          className="surface-raised flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-center text-[11px] text-ink-3"
        >
          <Icon size={15} className="text-ink-2" strokeWidth={1.8} />
          {label}
        </li>
      ))}
    </ul>
  );
}
