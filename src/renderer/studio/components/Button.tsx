import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'live' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary:
    'accent-gradient text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.28),0_8px_22px_-10px_var(--accent)] hover:brightness-110 active:brightness-95',
  secondary:
    'bg-white/[0.04] text-ink border border-line shadow-(--edge) hover:bg-white/[0.075] hover:border-line-strong',
  ghost: 'text-ink-2 hover:text-ink hover:bg-hover',
  live: 'bg-linear-to-b from-[#ff5470] to-[#e3214a] text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.3),0_8px_24px_-10px_var(--color-live)] hover:brightness-110 active:brightness-95',
  danger: 'text-live hover:bg-live/10',
};
const SIZES: Record<Size, string> = {
  sm: 'h-7 px-2.5 gap-1.5 text-xs rounded-lg',
  md: 'h-8 px-3 gap-2 text-[13px] rounded-[10px]',
  lg: 'h-10 px-4 gap-2 text-sm rounded-xl',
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
        'no-drag inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition duration-150 disabled:pointer-events-none disabled:opacity-40',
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
        'no-drag inline-flex shrink-0 items-center justify-center rounded-lg transition duration-150 disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' ? 'size-6' : 'size-8',
        active
          ? 'bg-accent/20 text-accent'
          : tone === 'danger'
            ? 'text-ink-3 hover:bg-live/15 hover:text-live'
            : 'text-ink-3 hover:bg-hover hover:text-ink',
        className,
      )}
      {...rest}
    >
      <Icon size={size === 'sm' ? 14 : 16} strokeWidth={2} />
    </button>
  );
});
