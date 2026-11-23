import { CircleExclamationPoint, Info, Sparkles, X } from 'lucide-react';
import { useUiStore, type Toast } from '../state/ui';

const ICON: Record<Toast['tone'], typeof Info> = {
  info: Info,
  soon: Sparkles,
  error: CircleExclamationPoint,
};

export function Toasts() {
  const toasts = useUiStore((s) => s.toasts);
  const dismiss = useUiStore((s) => s.dismiss);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex w-[380px] -translate-x-1/2 flex-col gap-2"
    >
      {toasts.map((t) => {
        const Icon = ICON[t.tone];
        return (
          <div
            key={t.id}
            className="animate-pop pointer-events-auto flex items-start gap-3 rounded-2xl border border-line-strong bg-[#15151d]/95 p-3.5 shadow-(--shadow-float) backdrop-blur-xl"
          >
            <Icon
              size={17}
              className={t.tone === 'error' ? 'shrink-0 text-live' : 'shrink-0 text-accent'}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold">{t.title}</div>
              {t.body && <div className="mt-0.5 text-xs leading-relaxed text-ink-3">{t.body}</div>}
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismiss(t.id)}
              className="text-ink-3 hover:text-ink"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
