import type { ReactNode } from 'react';
import { FEATURES, STATUS_LABEL, type FeatureId, type FeatureStatus } from '../features';
import { cn } from '../lib/cn';

type Tone = 'neutral' | 'accent' | 'ok' | 'live' | 'warn';

const TONES: Record<Tone, string> = {
  neutral: 'bg-white/[0.06] text-ink-2',
  accent: 'bg-accent/15 text-accent',
  ok: 'bg-ok/12 text-ok',
  live: 'bg-live/15 text-live',
  warn: 'bg-warn/12 text-warn',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-[18px] shrink-0 items-center gap-1 rounded-full px-2 text-[10.5px] font-semibold tracking-wide uppercase',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const STATUS_TONE: Record<FeatureStatus, Tone> = {
  available: 'ok',
  preview: 'accent',
  soon: 'neutral',
};

export function StatusBadge({ status }: { status: FeatureStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** A feature's status badge, hidden once the feature is available. */
export function FeatureBadge({ id }: { id: FeatureId }) {
  const { status } = FEATURES[id];
  return status === 'available' ? null : <StatusBadge status={status} />;
}
