import type { ReactNode } from 'react';
import {
  Activity,
  AudioLines,
  ChevronUp,
  Cpu,
  Gauge,
  MemoryStick,
  Monitor,
  SkipForward,
  type LucideIcon,
  Timer,
} from 'lucide-react';
import { Popover } from '../components/Popover';
import { Sparkline } from '../components/Sparkline';
import { streamSize } from '../../../engine/performance';
import { BEHIND_MS } from '../../../engine/uploadGuard';
import { cn } from '../lib/cn';
import { outputSummary } from '../lib/outputSummary';
import { useAppMetrics, type MetricsHistory } from '../lib/useAppMetrics';
import { STREAM_HISTORY } from '../lib/streamHistory';
import { useStreamHistory } from '../lib/useStreamHistory';
import { usePrefsStore } from '../state/prefs';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { Divider } from '../components/Divider';
import { useSessionStore } from '../state/session';
import { HealthPanel, last } from './HealthPanel';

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
  // Lightened while live: what's going out now, not what the settings say.
  const lightened = useSessionStore((s) =>
    s.status?.lightened && s.status.state !== 'idle' && s.status.height
      ? `${streamSize(s.status.height).width}×${s.status.height} · ${s.status.frameRate ?? 30} fps`
      : null,
  );

  return (
    <footer className="flex h-9 shrink-0 items-center gap-1 border-t border-line bg-black/20 px-2.5 text-[12px] text-ink-3">
      {lightened ? (
        <Item
          icon={Monitor}
          onClick={toOutput}
          tip="Lightened for this stream (settings unchanged)"
        >
          <span className="text-warn">{lightened}</span>
        </Item>
      ) : (
        <Item icon={Monitor} onClick={toOutput} tip="Output settings">
          <span className="text-ink-2">{out.size}</span>
          {out.fps && <span> · {out.fps}</span>}
        </Item>
      )}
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
  // Sampled all the time (not only while the panel is open), so it shows the last 2 minutes.
  const history = useStreamHistory();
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
              slots={STREAM_HISTORY}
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
      {() => <HealthPanel metrics={metrics} history={history} />}
    </Popover>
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
      {/* A minimum width, so values growing a digit don't shift what's beside them. */}
      <span
        className={cn('min-w-[4ch] text-right tabular-nums', warn ? 'text-warn' : 'text-ink-2')}
      >
        {value}
      </span>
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
