import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'live' | 'danger';
type Size = 'sm' | 'md' | 'lg';

/**
 * Solid, quiet buttons. Primary is off-white (the one main action on a surface); live is the
 * on-air red (going live, sending live), flat with a fine top highlight; no glows or gradients.
 */
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-bg enabled:hover:bg-white enabled:active:bg-ink-2',
  secondary:
    'bg-white/[0.05] text-ink border border-line enabled:hover:bg-white/[0.08] enabled:hover:border-line-strong',
  ghost: 'text-ink-2 enabled:hover:text-ink enabled:hover:bg-hover',
  live: 'bg-live text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.16)] enabled:hover:bg-live-hover enabled:active:bg-live-press',
  danger: 'text-live enabled:hover:bg-live/10',
};
const SIZES: Record<Size, string> = {
  sm: 'h-7 px-2.5 gap-1.5 text-xs rounded-md',
  md: 'h-8 px-3 gap-2 text-[13px] rounded-lg',
  lg: 'h-10 px-4 gap-2 text-sm rounded-lg',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'no-drag inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition duration-150 disabled:cursor-not-allowed disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {Icon && <Icon size={size === 'lg' ? 17 : 15} strokeWidth={2} />}
      {children}
    </button>
  );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  /** Accessible name, also shown as the tooltip. */
  label: string;
  size?: 'sm' | 'md';
  active?: boolean;
  /** 'danger' reddens on hover (remove, delete). */
  tone?: 'default' | 'danger';
  tipSide?: 'top' | 'bottom';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    icon: Icon,
    label,
    size = 'md',
    active,
    tone = 'default',
    tipSide,
    className,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      data-tip={label}
      data-tip-side={tipSide}
      className={cn(
        'no-drag inline-flex shrink-0 items-center justify-center rounded-lg transition duration-150 disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' ? 'size-6' : 'size-8',
        active
          ? 'bg-accent/20 text-accent'
          : tone === 'danger'
            ? 'text-ink-3 enabled:hover:bg-live/15 enabled:hover:text-live'
            : 'text-ink-3 enabled:hover:bg-hover enabled:hover:text-ink',
        className,
      )}
      {...rest}
    >
      <Icon size={size === 'sm' ? 14 : 16} strokeWidth={2} />
    </button>
  );
});
