import { useLayoutEffect, useRef } from 'react';
import { CircleExclamationPoint, Clock, Info, X } from 'lucide-react';
import { Button } from '../components/Button';
import { useUiStore, type Toast } from '../state/ui';

const ICON: Record<Toast['tone'], typeof Info> = {
  info: Info,
  soon: Clock,
  error: CircleExclamationPoint,
};

/**
 * Notices, in the browser's top layer: shown again whenever they change, so a notice raised from
 * inside an open dialog (a modal is in the top layer too, and makes the page beneath inert)
 * appears over it and can be clicked. `text-ink` on the stack: a popover takes the browser's own
 * text colour (black) otherwise. An action sits beside the words, not under them.
 */
export function Toasts() {
  const toasts = useUiStore((s) => s.toasts);
  const dismiss = useUiStore((s) => s.dismiss);
  const stack = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = stack.current;
    if (!el) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  return (
    <div
      ref={stack}
      popover="manual"
      aria-live="polite"
      style={{ inset: 'auto', left: '50%', bottom: 20, transform: 'translateX(-50%)' }}
      className="pointer-events-none fixed m-0 flex w-[380px] flex-col gap-2 overflow-visible border-0 bg-transparent p-0 text-ink"
    >
      {toasts.map((t) => {
        const Icon = ICON[t.tone];
        return (
          <div
            key={t.id}
            className="animate-pop pointer-events-auto flex items-center gap-3 rounded-xl border border-line-strong bg-overlay py-3 pr-3 pl-3.5 shadow-(--shadow-float)"
          >
            <Icon
              size={16}
              className={
                t.tone === 'error'
                  ? 'shrink-0 self-start text-live'
                  : 'shrink-0 self-start text-accent'
              }
            />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] leading-4 font-semibold">{t.title}</div>
              {t.body && <div className="mt-1 text-xs leading-snug text-ink-2">{t.body}</div>}
            </div>
            {t.action && (
              <Button
                size="sm"
                className="shrink-0"
                onClick={() => {
                  t.action?.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </Button>
            )}
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismiss(t.id)}
              className="shrink-0 self-start text-ink-3 hover:text-ink"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
