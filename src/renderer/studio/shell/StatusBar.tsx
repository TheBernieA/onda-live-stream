import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Activity, AudioLines, Columns2, Cpu, MemoryStick, Monitor } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppMetrics } from '../../../electron/ipcContract';
import { cn } from '../lib/cn';
import { outputSummary } from '../lib/outputSummary';
import { usePrefsStore } from '../state/prefs';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';

const POLL_MS = 2000;

/** Onda's CPU and memory, asked every 2 s while the window is visible. */
function useAppMetrics(): AppMetrics | null {
  const [m, setM] = useState<AppMetrics | null>(null);
  const timer = useRef(0);
  useEffect(() => {
    const tick = (): void => {
      if (document.visibilityState === 'visible')
        void window.onda.appMetrics().then((v) => v && setM(v));
    };
    tick();
    timer.current = window.setInterval(tick, POLL_MS);
    return () => clearInterval(timer.current);
  }, []);
  return m;
}

/** The strip along the bottom: what the stream will be, and how the computer is doing. */
export function StatusBar() {
  const performance = usePrefsStore((s) => s.performance);
  const outputMode = usePrefsStore((s) => s.outputMode);
  const quality = usePrefsStore((s) => s.quality);
  const studioMode = useStudioStore((s) => s.studioMode);
  const openSettings = useUiStore((s) => s.openSettings);
  const metrics = useAppMetrics();
  const out = outputSummary({ performance, outputMode, quality });

  return (
    <footer className="flex h-7 shrink-0 items-center gap-1 border-t border-line px-3 text-[11px] text-ink-3">
      <Item icon={Monitor} onClick={() => openSettings('output')} tip="Output settings">
        {out.size}
        {out.fps && <span className="text-ink-3/70"> · {out.fps}</span>}
      </Item>
      <Item icon={Activity} onClick={() => openSettings('output')} tip="Video encoder">
        {out.encoder}
      </Item>
      {out.audio && (
        <Item icon={AudioLines} onClick={() => openSettings('output')} tip="Audio bitrate">
          {out.audio}
        </Item>
      )}
      <div className="flex-1" />
      {studioMode && (
        <span className="mr-2 flex items-center gap-1.5 text-accent">
          <Columns2 size={12} /> Studio mode
        </span>
      )}
      <Item icon={Cpu} tip="Onda’s share of the processor">
        <span className="tabular-nums">{metrics ? `${metrics.cpu.toFixed(1)}%` : '—'}</span>
        <span className="ml-1.5 inline-block h-1 w-10 overflow-hidden rounded-full bg-white/[0.07] align-middle">
          <span
            className={cn(
              'block h-full rounded-full',
              (metrics?.cpu ?? 0) > 70 ? 'bg-warn' : 'bg-ok',
            )}
            style={{ width: `${Math.min(100, metrics?.cpu ?? 0)}%` }}
          />
        </span>
      </Item>
      <Item icon={MemoryStick} tip="Memory Onda is using">
        <span className="tabular-nums">
          {metrics ? `${metrics.memoryMB.toLocaleString()} MB` : '—'}
        </span>
      </Item>
      <span className="ml-2 font-mono text-[10.5px] text-ink-3/70">v{__APP_VERSION__}</span>
    </footer>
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
  onClick?: () => void;
  tip: string;
}) {
  const body = (
    <>
      <Icon size={12} className="shrink-0" />
      {children}
    </>
  );
  const cls = 'flex h-6 items-center gap-1.5 rounded-md px-2';
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      data-tip={tip}
      data-tip-side="top"
      className={cn(cls, 'hover:bg-white/[0.04] hover:text-ink-2')}
    >
      {body}
    </button>
  ) : (
    <span data-tip={tip} data-tip-side="top" className={cls}>
      {body}
    </span>
  );
}
