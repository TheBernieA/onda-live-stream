import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';

interface ModalProps {
  title: ReactNode;
  /** Shown under the title. */
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}

/**
 * A popup over the studio, on the native <dialog>: focus starts in its first field and stays
 * inside it, Escape closes it, and so does a click on the dimmed backdrop.
 */
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = 'w-[520px]',
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal();
    // The dialog focuses its first button (Close, which would flash its tooltip); start in the
    // first field instead, or on the dialog itself when it has none.
    (d.querySelector<HTMLElement>('input:not([type=hidden]), textarea, select') ?? d).focus();
  }, []);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`animate-pop m-auto max-h-[86vh] max-w-[calc(100vw-48px)] ${width} overflow-hidden rounded-3xl border outline-none border-line-strong bg-[#111118] p-0 text-ink shadow-(--shadow-float) backdrop:bg-black/60 backdrop:backdrop-blur-sm`}
    >
      <div className="flex max-h-[86vh] flex-col">
        <header className="flex items-start gap-3 px-6 pt-5 pb-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
            {subtitle && <div className="mt-1 text-xs text-ink-3">{subtitle}</div>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">{children}</div>
        {footer && (
          <footer className="flex items-center gap-2 border-t border-line bg-black/20 px-6 py-3.5">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  );
}
