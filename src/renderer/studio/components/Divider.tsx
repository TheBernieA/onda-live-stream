import { cn } from '../lib/cn';

/** A thin vertical rule between groups of controls (toolbars, headers, status bar). */
export function Divider({ className }: { className?: string }) {
  return <span aria-hidden className={cn('h-4 w-px shrink-0 bg-line-strong', className)} />;
}
