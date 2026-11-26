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
import { Button } from '../components/Button';
import { Popover } from '../components/Popover';
import { Sparkline } from '../components/Sparkline';
import { streamSize } from '../../../engine/performance';
import { BEHIND_MS } from '../../../engine/uploadGuard';
import { cn } from '../lib/cn';
import { streamMode } from '../lib/format';
import { outputSummary } from '../lib/outputSummary';
import { HISTORY, useAppMetrics, type MetricsHistory } from '../lib/useAppMetrics';
import {
  connectionSummary,
  sentKbps,
  STREAM_HISTORY,
  type StreamHistory,
} from '../lib/streamHistory';
import { useStreamHistory } from '../lib/useStreamHistory';
import { usePrefsStore } from '../state/prefs';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { SectionLabel } from '../components/SectionLabel';
import { Divider } from '../components/Divider';
import { useSessionStore } from '../state/session';
import { useLiveStatsStore, youtubeProblem } from '../state/liveStats';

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
      {() => <HealthPanel metrics={metrics} history={history} />}
    </Popover>
  );
}

const STATE_BADGE: Record<string, { label: string; tone: string }> = {
  live: { label: 'LIVE', tone: 'border-live/40 text-live' },
  rec: { label: 'REC', tone: 'border-live/40 text-live' },
  reconnecting: { label: 'RECONNECTING', tone: 'border-warn/40 text-warn' },
  starting: { label: 'STARTING', tone: 'border-warn/40 text-warn' },
  off: { label: 'OFFLINE', tone: 'border-line text-ink-3' },
};

const ADVICE = {
  upload:
    'Your upload can’t carry this picture size even at the lowest bitrate. A smaller picture looks better at the bitrate it carries: lighten the stream, or use a wired connection.',
  computer:
    'This computer can’t encode fast enough: frames reach the encoder late. Onda eased off the studio’s own work; lighten the stream (a 2–3 second pause for viewers) or close other busy apps.',
} as const;

function HealthPanel({ metrics, history }: { metrics: MetricsHistory; history: StreamHistory }) {
  const status = useSessionStore((s) => s.status);
  const lighten = useSessionStore((s) => s.lighten);
  const restore = useSessionStore((s) => s.restore);
  const cpu = last(metrics.cpu);
  const mem = last(metrics.memoryMB);
  const running = status !== null && status.state !== 'idle';
  const live = status?.state === 'live' ? status : null;
  const badge = !running
    ? STATE_BADGE.off
    : status.error === 'reconnecting'
      ? STATE_BADGE.reconnecting
      : status.state === 'starting'
        ? STATE_BADGE.starting
        : status.streaming
          ? STATE_BADGE.live
          : STATE_BADGE.rec;
  const conn = connectionSummary(status);
  const youtube = youtubeProblem(useLiveStatsStore((s) => s.stats.youtube));
  const kbps = live && sentKbps(live) > 0 ? sentKbps(live) : undefined;
  const targetOnly = live?.kbpsSource === 'target' && !live.adaptedKbps;
  const target = Math.max(1000, ...history.kbps) * 1.15;

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[14px] font-semibold">Health</h2>
        <span
          className={cn(
            'flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wider',
            badge?.tone,
          )}
        >
          <span className={cn('size-1.5 rounded-full bg-current', running && 'animate-pulse')} />
          {badge?.label}
        </span>
      </div>
      {running && status.streaming && youtube && (
        <div className="mb-3 rounded-lg bg-warn/10 px-3 py-2 text-[12px] text-warn">
          <strong className="font-semibold">{youtube.title}.</strong> {youtube.body}
        </div>
      )}
      {live?.advice && (
        <div className="mb-3 rounded-lg bg-warn/10 px-3 py-2 text-[12px] text-warn">
          {ADVICE[live.advice]}
          {live.canLighten && (
            <Button size="sm" className="mt-2" onClick={() => void lighten()}>
              Lighten stream
            </Button>
          )}
        </div>
      )}
      {live?.lightened && live.height && (
        <div className="mb-3 text-[11.5px] text-ink-3">
          Lightened to {streamMode(live.height, live.frameRate)} for now
          {live.lightened === 'auto' ? ' (by Onda)' : ''}. Your settings are unchanged.
          {live.canRestore && live.restoreTo && (
            <Button size="sm" className="mt-2" onClick={() => void restore()}>
              Back to {streamMode(live.restoreTo.height, live.restoreTo.fps)}
            </Button>
          )}
        </div>
      )}
      <Group
        title={status?.streaming === false && running ? 'Recording' : 'Stream'}
        note={
          running
            ? 'Every 2 seconds, for the last 2 minutes.'
            : history.fps.length
              ? 'The last stream’s final 2 minutes.'
              : 'Live readings appear when you go live.'
        }
      >
        <div className="grid grid-cols-3 gap-2">
          <Tile
            icon={Gauge}
            label="Bitrate"
            value={kbps === undefined ? '—' : kbps.toLocaleString()}
            unit={targetOnly ? 'kb/s target' : 'kb/s'}
            warn={Boolean(live?.adaptedKbps)}
            tip={
              live?.adaptedKbps
                ? 'Lowered so your upload keeps up; it climbs back when it can.'
                : targetOnly
                  ? 'The rate the stream is set to. ffmpeg doesn’t report what it sends to several outputs; Delay shows whether the upload keeps up.'
                  : 'What the stream sends.'
            }
          >
            <Sparkline
              values={history.kbps}
              slots={STREAM_HISTORY}
              max={target}
              className="h-6 w-full"
            />
          </Tile>
          <Tile
            icon={Activity}
            label="Frame rate"
            value={live ? String(Math.round(live.fps)) : '—'}
            unit="fps"
            tip="Frames the encoder turns out each second."
          >
            <Sparkline
              values={history.fps}
              slots={STREAM_HISTORY}
              max={Math.max(30, ...history.fps) * 1.1}
              className="h-6 w-full"
            />
          </Tile>
          <Tile
            icon={SkipForward}
            label="Late frames"
            value={live ? String(live.dropped) : '—'}
            unit="in all"
            // Late while the upload stalls is the delay's story (its tile warns), not this one's.
            warn={(last(history.late) ?? 0) > 2 && (live?.delayMs ?? 0) < 1000}
            tip="Frames the encoder couldn’t take on time, sent as a repeat of the picture. A few now and then are fine. While the upload stalls, ffmpeg can’t take frames either: the note counts those (“upload”), not the computer’s."
            extra={
              live?.droppedUpload ? `${live.droppedUpload.toLocaleString()} upload` : undefined
            }
          >
            <Sparkline
              values={history.late}
              slots={STREAM_HISTORY}
              max={Math.max(4, ...history.late)}
              className="h-6 w-full"
            />
          </Tile>
          <Tile
            icon={Clock}
            label="Delay"
            value={live?.delayMs != null ? (live.delayMs / 1000).toFixed(1) : '—'}
            unit="s behind"
            warn={(live?.delayMs ?? 0) > BEHIND_MS}
            tip="How far behind live the stream leaves this computer. It grows when the upload can’t keep up."
          >
            <Sparkline
              values={history.delay}
              slots={STREAM_HISTORY}
              max={Math.max(2, ...history.delay)}
              className="h-6 w-full"
            />
          </Tile>
          <Tile
            icon={Cpu}
            label="Encoder speed"
            value={live ? live.speed.toFixed(2) : '—'}
            unit="×"
            warn={live !== null && live.speed > 0 && live.speed < 0.95}
            tip="1.00× keeps up with real time; below 0.95× the computer is falling behind."
          >
            <Sparkline
              values={history.speed}
              slots={STREAM_HISTORY}
              max={1.2}
              className="h-6 w-full"
            />
          </Tile>
          <Tile
            icon={Wifi}
            label="Connection"
            value={conn.text}
            unit=""
            warn={conn.tone === 'warn' || conn.tone === 'bad'}
            small
          >
            <ul className="flex h-6 flex-col justify-end text-[10.5px] text-ink-3">
              {(status?.streaming ? status.destinations : []).slice(0, 2).map((d) => (
                <li key={d.id} className="flex items-center gap-1.5 truncate">
                  <span
                    className={cn(
                      'size-1.5 shrink-0 rounded-full',
                      d.state === 'ok' ? 'bg-ok' : d.state === 'failed' ? 'bg-live' : 'bg-warn',
                    )}
                  />
                  <span className="truncate">{d.name}</span>
                </li>
              ))}
            </ul>
          </Tile>
        </div>
      </Group>
      <Group title="This computer" note="Onda’s own use, every 2 seconds, for the last 2 minutes.">
        <div className="grid grid-cols-2 gap-2">
          <Tile
            icon={Cpu}
            label="CPU"
            value={cpu === undefined ? '—' : cpu.toFixed(1)}
            unit="%"
            extra={metrics.encoder ? `encoder ${metrics.encoder.cpu.toFixed(1)}%` : undefined}
            tip="Share of the whole computer, the encoder (ffmpeg) included."
          >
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
            extra={metrics.encoder ? `encoder ${metrics.encoder.memoryMB} MB` : undefined}
            tip="Every Onda process, the encoder (ffmpeg) included."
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
  warn = false,
  tip,
  extra,
  small = false,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  unit: string;
  warn?: boolean;
  tip?: string;
  /** A note after the unit (e.g. the encoder's part). */
  extra?: string | undefined;
  /** A word rather than a number. */
  small?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="surface-raised rounded-xl px-3 pt-2.5 pb-2" data-tip={tip}>
      <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
        <Icon size={12} />
        {label}
      </div>
      <div className="mt-0.5 flex min-w-0 items-baseline gap-1">
        <span
          className={cn(
            // The reading never gives way to its note: the note truncates instead.
            'shrink-0 font-semibold tabular-nums',
            small ? 'text-[14px] leading-[27px]' : 'text-[18px]',
            value === '—' ? 'text-ink-3' : warn ? 'text-warn' : 'text-ink',
          )}
        >
          {value}
        </span>
        <span className="shrink-0 text-[11px] whitespace-nowrap text-ink-3">{unit}</span>
        {extra && (
          <span className="ml-auto min-w-0 truncate text-[10.5px] text-ink-3">{extra}</span>
        )}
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
