import { useId } from 'react';
import { sparkPath } from '../lib/sparkline';

/** A small line graph with a soft fill; a dashed flat line when there's nothing yet. */
export function Sparkline({
  values,
  slots,
  max,
  className,
}: {
  values: readonly number[];
  slots: number;
  max?: number;
  className?: string;
}) {
  const id = useId();
  const W = 100;
  const H = 24;
  const line = sparkPath(values, W, H, slots, max);
  if (!line) {
    return (
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} aria-hidden>
        <path
          d={`M0 ${H - 4} H${W}`}
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="3 3"
          className="text-white/12"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  const startX = line.slice(1, line.indexOf(' '));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W} ${H} L${startX} ${H} Z`} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}
