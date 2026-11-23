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
  { icon: Cpu, label: 'CPU', unit: '%' },
  { icon: Wifi, label: 'Connection', unit: '' },
];

export function StatsDock() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-1.5 p-2.5">
      {STATS.map(({ icon: Icon, label, unit }) => (
        <div key={label} className="rounded-xl border border-line bg-bg/40 px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
            <Icon size={12} />
            {label}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="font-mono text-lg font-medium text-ink-2 tabular-nums">—</span>
            <span className="text-[10.5px] text-ink-3">{unit}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
