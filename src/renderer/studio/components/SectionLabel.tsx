import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

/** The small uppercase label over a group (a panel's sections, a menu's groups). */
export function SectionLabel({
  children,
  className,
  as: Tag = 'h3',
}: {
  children: ReactNode;
  className?: string;
  as?: 'h3' | 'h4' | 'div';
}) {
  return (
    <Tag
      className={cn('text-[10.5px] font-semibold tracking-[0.1em] text-ink-3 uppercase', className)}
    >
      {children}
    </Tag>
  );
}
