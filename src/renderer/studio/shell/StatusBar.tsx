import type { ReactNode } from 'react';
import {
  Activity,
  AudioLines,
  ChevronUp,
  Clock,
  Cpu,
  Gauge,
  MemoryStick,
  Monitor,
  SkipForward,
  Wifi,
  type LucideIcon,
  Timer,
} from 'lucide-react';
import { Popover } from '../components/Popover';
import { Sparkline } from '../components/Sparkline';
import { BEHIND_MS } from '../../../engine/uploadGuard';
import { cn } from '../lib/cn';
import { outputSummary } from '../lib/outputSummary';
import { HISTORY, useAppMetrics, type MetricsHistory } from '../lib/useAppMetrics';
import { usePrefsStore } from '../state/prefs';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { SectionLabel } from '../components/SectionLabel';
import { Divider } from '../components/Divider';
import { useSessionStore } from '../state/session';

/** The stream's readings (StreamStatus in src/engine/types.ts); filled in once the session is connected. */
const STREAM_READINGS: { icon: LucideIcon; label: string; unit: string }[] = [
  { icon: Gauge, label: 'Bitrate', unit: 'kb/s' },
  { icon: Activity, label: 'Frame rate', unit: 'fps' },
  { icon: SkipForward, label: 'Dropped', unit: 'frames' },
  { icon: Clock, label: 'Delay', unit: 's' },
  { icon: Cpu, label: 'Encoder speed', unit: '×' },
  { icon: Wifi, label: 'Connection', unit: '' },
];

const last = (list: number[]): number | undefined => list[list.length - 1];

/**
 * The bar along the bottom: what the stream will be (left), and a monitor of the stream and the
 * computer (right) that opens the Health panel.
 */
export function StatusBar() {
  const performance = usePrefsStore((s) => s.performance);
  const outputMode = usePrefsStore((s) => s.outputMode);
  const quality = usePrefsStore((s) => s.quality);
  const studioMode = useStudioStore((s) => s.studioMode);
  const openSettings = useUiStore((s) => s.openSettings);
  const metrics = useAppMetrics();
  const out = outputSummary({ performance, outputMode, quality });
  const toOutput = (): void => openSettings('output');

  return (
    <footer className="flex h-9 shrink-0 items-center gap-1 border-t border-line bg-black/20 px-2.5 text-[12px] text-ink-3">
      <Item icon={Monitor} onClick={toOutput} tip="Output settings">
        <span className="text-ink-2">{out.size}</span>
        {out.fps && <span> · {out.fps}</span>}
      </Item>
      <Item icon={Activity} onClick={toOutput} tip="Video encoder">
        {out.encoder}
      </Item>
      {out.audio && (
        <Item icon={AudioLines} onClick={toOutput} tip="Audio bitrate">
          {out.audio}
        </Item>
      )}
      {studioMode && (
        <span className="ml-2 rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-ink-2">
          Studio mode
        </span>
      )}
      <div className="flex-1" />
      <HealthMonitor metrics={metrics} />
    </footer>
  );
}

/** The always-visible readings; a click opens the Health panel. */
function HealthMonitor({ metrics }: { metrics: MetricsHistory }) {
  const stream = useSessionStore((s) => s.status);
  const live = stream?.state === 'live' ? stream : null;
  const cpu = last(metrics.cpu);
  const mem = last(metrics.memoryMB);
  return (
    <Popover
      side="top"
      align="end"
      className="w-[600px] p-0"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label="Stream and system health"
          className={cn(
            'flex h-7 items-center gap-3 rounded-lg border px-2.5 transition',
            open
              ? 'border-line-strong bg-white/[0.06] text-ink-2'
              : 'border-transparent hover:border-line hover:bg-white/[0.03]',
          )}
        >
          <Reading
            icon={Gauge}
            value={
              live?.adaptedKbps
                ? String(live.adaptedKbps)
                : live?.kbps
                  ? String(Math.round(live.kbps))
                  : '—'
            }
            unit="kb/s"
            warn={Boolean(live?.adaptedKbps)}
            tip={
              live?.adaptedKbps
                ? `Lowered to ${live.adaptedKbps} kb/s so your upload keeps up`
                : 'Bitrate'
            }
          />
          <Reading
            icon={Timer}
            value={live?.delayMs != null ? (live.delayMs / 1000).toFixed(1) : '—'}
            unit="s behind"
            warn={(live?.delayMs ?? 0) > BEHIND_MS}
            tip="How far behind live the stream leaves this computer. It grows when your upload can’t keep up."
          />
          <Reading icon={Activity} value={live ? String(Math.round(live.fps)) : '—'} unit="fps" />
          <Reading
            icon={SkipForward}
            value={live ? String(live.dropped) : '—'}
            unit="late"
            warn={false}
            tip="Frames that went to the encoder late (it wasn’t taking them: usually a slow upload)"
          />
          <Divider className="h-3.5" />
          <span className="flex items-center gap-1.5">
            <Cpu size={13} />
            <Sparkline
              values={metrics.cpu}
              slots={HISTORY}
              max={Math.max(10, ...metrics.cpu)}
              className="h-3.5 w-12"
            />
            <span className="w-11 text-right text-ink-2 tabular-nums">
              {cpu === undefined ? '—' : `${cpu.toFixed(1)}%`}
            </span>
          </span>
          <span className="flex items-center gap-1.5">
            <MemoryStick size={13} />
            <span className="text-ink-2 tabular-nums">
              {mem === undefined ? '—' : `${mem.toLocaleString()} MB`}
            </span>
          </span>
          <ChevronUp size={14} className={cn('transition-transform', open && 'rotate-180')} />
        </button>
      )}
    >
      {() => <HealthPanel metrics={metrics} />}
    </Popover>
  );
}

function HealthPanel({ metrics }: { metrics: MetricsHistory }) {
  const cpu = last(metrics.cpu);
  const mem = last(metrics.memoryMB);
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[14px] font-semibold">Health</h2>
        <span className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wider text-ink-3">
          <span className="size-1.5 rounded-full bg-ink-3" /> OFFLINE
        </span>
      </div>
      <Group title="Stream" note="Live readings appear when you go live.">
        <div className="grid grid-cols-3 gap-2">
          {STREAM_READINGS.map((r) => (
            <Tile key={r.label} icon={r.icon} label={r.label} value="—" unit={r.unit}>
              <Sparkline values={[]} slots={HISTORY} className="h-6 w-full" />
            </Tile>
          ))}
        </div>
      </Group>
      <Group title="This computer" note="Onda’s own use, every 2 seconds, for the last 2 minutes.">
        <div className="grid grid-cols-2 gap-2">
          <Tile icon={Cpu} label="CPU" value={cpu === undefined ? '—' : cpu.toFixed(1)} unit="%">
            <Sparkline
              values={metrics.cpu}
              slots={HISTORY}
              max={Math.max(10, ...metrics.cpu)}
              className="h-10 w-full"
            />
          </Tile>
          <Tile
            icon={MemoryStick}
            label="Memory"
            value={mem === undefined ? '—' : mem.toLocaleString()}
            unit="MB"
          >
            <Sparkline
              values={metrics.memoryMB}
              slots={HISTORY}
              max={Math.max(256, ...metrics.memoryMB) * 1.15}
              className="h-10 w-full"
            />
          </Tile>
        </div>
      </Group>
    </div>
  );
}

function Group({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="mt-3 first-of-type:mt-0">
      <div className="mb-2 flex items-baseline justify-between">
        <SectionLabel>{title}</SectionLabel>
        <span className="text-[11px] text-ink-3">{note}</span>
      </div>
      {children}
    </section>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  unit,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  unit: string;
  children: ReactNode;
}) {
  return (
    <div className="surface-raised rounded-xl px-3 pt-2.5 pb-2">
      <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
        <Icon size={12} />
        {label}
      </div>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span
          className={cn(
            'text-[18px] font-semibold tabular-nums',
            value === '—' ? 'text-ink-3' : 'text-ink',
          )}
        >
          {value}
        </span>
        <span className="text-[11px] text-ink-3">{unit}</span>
      </div>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Reading({
  icon: Icon,
  value,
  unit,
  warn = false,
  tip,
}: {
  icon: LucideIcon;
  value: string;
  unit: string;
  warn?: boolean;
  tip?: string;
}) {
  return (
    <span
      className={cn('flex items-center gap-1', warn && 'text-warn')}
      data-tip={tip}
      data-tip-side="top"
    >
      <Icon size={13} />
      <span className={cn('tabular-nums', warn ? 'text-warn' : 'text-ink-2')}>{value}</span>
      <span className="text-[11px]">{unit}</span>
    </span>
  );
}

function Item({
  icon: Icon,
  children,
  onClick,
  tip,
}: {
  icon: LucideIcon;
  children: ReactNode;
  onClick: () => void;
  tip: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-tip={tip}
      data-tip-side="top"
      className="flex h-7 items-center gap-1.5 rounded-lg px-2 hover:bg-white/[0.04] hover:text-ink-2"
    >
      <Icon size={13} className="shrink-0" />
      {children}
    </button>
  );
}
