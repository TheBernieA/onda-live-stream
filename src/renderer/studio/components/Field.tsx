import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '../lib/cn';
import { Switch } from './Switch';

/** A settings row: label and hint on the left, the control on the right. */
export function Row({
  label,
  hint,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-6 py-3.5', className)}>
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-ink">{label}</div>
        {hint && <div className="mt-0.5 text-xs leading-relaxed text-ink-3">{hint}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

/**
 * A switch with its label and a line of help, in a panel (small) or boxed in a form. Settings
 * pages use Row; popups and side panels use this.
 */
export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  boxed = false,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (on: boolean) => void;
  boxed?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3',
        boxed && 'rounded-xl border border-line px-3 py-2.5',
      )}
    >
      <div className="min-w-0">
        <div className="text-[12.5px] font-medium">{label}</div>
        {hint && <div className="text-[11px] leading-relaxed text-ink-3">{hint}</div>}
      </div>
      <Switch checked={checked} label={label} onChange={onChange} />
    </div>
  );
}

const control =
  'no-drag h-8 rounded-[10px] border border-line bg-bg/70 px-3 text-[13px] text-ink placeholder:text-ink-3 transition outline-none hover:border-line-strong focus:border-accent/60 focus:ring-3 focus:ring-accent/15 disabled:opacity-40';

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...rest }, ref) {
    return <input ref={ref} className={cn(control, className)} {...rest} />;
  },
);

export const TextArea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextArea({ className, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(control, 'h-auto w-full resize-none py-2 leading-snug', className)}
      {...rest}
    />
  );
});

/**
 * A field in a dialog or panel: its label above the control, an optional note at the label's
 * right (a character count, a short hint; `asideWarn` colours it), and a hint or an error under
 * it. `children` may take the id to give the control, so the label points at it.
 */
export function StackedField({
  label,
  aside,
  asideWarn = false,
  hint,
  error,
  children,
}: {
  label: string;
  aside?: string | undefined;
  asideWarn?: boolean;
  hint?: ReactNode;
  error?: string | undefined;
  children: ReactNode | ((id: string) => ReactNode);
}) {
  const id = useId();
  const pointed = typeof children === 'function';
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        {pointed ? (
          <label htmlFor={id} className="text-xs font-medium text-ink-2">
            {label}
          </label>
        ) : (
          <span className="text-xs font-medium text-ink-2">{label}</span>
        )}
        {aside && (
          <span
            className={cn(
              'font-mono text-[10.5px] tabular-nums',
              asideWarn ? 'text-warn' : 'text-ink-3',
            )}
          >
            {aside}
          </span>
        )}
      </div>
      <div className={cn(error && '[&_input]:border-live/70')}>
        {pointed ? children(id) : children}
      </div>
      {error ? (
        <div className="text-xs text-live">{error}</div>
      ) : (
        hint && <div className="text-xs text-ink-3">{hint}</div>
      )}
    </div>
  );
}
