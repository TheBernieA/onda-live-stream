import { Activity, Clock, Cpu, Gauge, SkipForward, Wifi } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Stat {
  icon: LucideIcon;
  label: string;
  unit: string;
}

/** The readings the session will fill in (StreamStatus in src/engine/types.ts). */
const STATS: Stat[] = [
  { icon: Gauge, label: 'Bitrate', unit: 'kb/s' },
  { icon: Activity, label: 'Frame rate', unit: 'fps' },
  { icon: SkipForward, label: 'Dropped', unit: 'frames' },
  { icon: Clock, label: 'Delay', unit: 's' },
  { icon: Cpu, label: 'Encoder', unit: 'speed' },
  { icon: Wifi, label: 'Connection', unit: '' },
];

/** A flat, dashed line where each reading's history will draw. */
function IdleSpark() {
  return (
    <svg viewBox="0 0 100 20" preserveAspectRatio="none" className="h-4 w-full" aria-hidden>
      <path
        d="M0 14 H100"
        stroke="currentColor"
        strokeWidth="1"
        strokeDasharray="3 3"
        className="text-white/12"
      />
    </svg>
  );
}

export function StatsDock() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-1.5 p-2.5">
      {STATS.map(({ icon: Icon, label, unit }) => (
        <div key={label} className="surface-raised rounded-xl px-3 pt-2.5 pb-1.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-medium tracking-wide text-ink-3 uppercase">
            <Icon size={11} />
            {label}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[17px] font-semibold text-ink-3 tabular-nums">—</span>
            <span className="text-[10.5px] text-ink-3">{unit}</span>
          </div>
          <IdleSpark />
        </div>
      ))}
    </div>
  );
}
