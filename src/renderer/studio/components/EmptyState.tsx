import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** A friendly placeholder: a glowing icon, a line of title, a line of help, and actions. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  actions,
}: {
  icon: LucideIcon;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-32 flex-col items-center justify-center px-6 py-6 text-center">
      <div className="relative mb-3">
        <div className="accent-gradient absolute inset-0 rounded-2xl opacity-30 blur-xl" />
        <div className="relative grid size-11 place-items-center rounded-2xl border border-line-strong bg-raised">
          <Icon size={20} className="text-ink" />
        </div>
      </div>
      <div className="text-[13px] font-semibold text-ink">{title}</div>
      {children && (
        <div className="mt-1 max-w-64 text-xs leading-relaxed text-ink-3">{children}</div>
      )}
      {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}
