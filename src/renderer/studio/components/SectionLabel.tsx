import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

/** The small label over a group (a panel's sections, a menu's groups). */
export function SectionLabel({
  children,
  className,
  as: Tag = 'h3',
}: {
  children: ReactNode;
  className?: string;
  as?: 'h3' | 'h4' | 'div';
}) {
  return <Tag className={cn('text-[11.5px] font-medium text-ink-3', className)}>{children}</Tag>;
}
