import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';
import { placePopover } from '../lib/placePopover';
import { useDismiss } from '../lib/useDismiss';

interface PopoverProps {
  /** The trigger; call `toggle` from its onClick. */
  trigger: (p: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'start' | 'end';
  side?: 'bottom' | 'top';
  className?: string;
}

/**
 * A floating panel anchored to its trigger; closes on outside click or Escape. It opens in the
 * browser's top layer (the popover attribute), so no panel, dock or scroll area can cover or
 * clip it, and is placed against the trigger, inside the window, as things move.
 */
export function Popover({
  trigger,
  children,
  align = 'start',
  side = 'bottom',
  className,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  useDismiss(ref, open, close);

  useLayoutEffect(() => {
    const el = panel.current;
    const anchor = ref.current;
    if (!open || !el || !anchor) return;
    el.showPopover();
    const place = (): void => {
      el.style.maxHeight = '';
      const p = placePopover(
        anchor.getBoundingClientRect(),
        { width: el.offsetWidth, height: el.offsetHeight },
        { side, align },
        { width: window.innerWidth, height: window.innerHeight },
      );
      el.style.left = `${p.left}px`;
      el.style.top = `${p.top}px`;
      el.style.maxHeight = `${p.maxHeight}px`;
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(el);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      resized.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      if (el.isConnected && el.matches(':popover-open')) el.hidePopover();
    };
  }, [open, side, align]);

  return (
    <div ref={ref} className="no-drag relative">
      {trigger({ open, toggle })}
      {open && (
        <div
          ref={panel}
          popover="manual"
          role="dialog"
          className={cn(
            'animate-pop fixed inset-auto m-0 overflow-auto rounded-2xl border border-line-strong bg-[#121219]/95 p-1.5 text-ink shadow-(--shadow-float) backdrop-blur-xl',
            className,
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  icon?: LucideIcon;
  label: string;
  hint?: string;
  onSelect: () => void;
  trailing?: ReactNode;
  disabled?: boolean;
  tone?: 'default' | 'danger';
}

export function MenuItem({
  icon: Icon,
  label,
  hint,
  onSelect,
  trailing,
  disabled,
  tone,
}: MenuItemProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition hover:bg-white/[0.06] disabled:pointer-events-none disabled:opacity-40',
        tone === 'danger' ? 'text-live' : 'text-ink',
      )}
    >
      {Icon && <Icon size={15} className={tone === 'danger' ? '' : 'text-ink-2'} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px]">{label}</span>
        {hint && <span className="block truncate text-[11.5px] text-ink-3">{hint}</span>}
      </span>
      {trailing}
    </button>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <div className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold tracking-wider text-ink-3 uppercase">
      {children}
    </div>
  );
}
