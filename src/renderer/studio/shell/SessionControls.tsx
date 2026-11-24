import { useEffect, useState } from 'react';
import { Circle, Square } from 'lucide-react';
import { Button } from '../components/Button';
import { cn } from '../lib/cn';
import { askConfirm } from '../state/confirm';
import { useCoverStore } from '../state/cover';
import { useSessionStore } from '../state/session';

/** "1:02:07" since an ISO time, ticking once a second. */
function useElapsed(since: string | null): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [since]);
  if (!since) return '0:00';
  const s = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Offline, connecting, live or recording (with the time), or covered, at a glance. */
export function SessionState() {
  const status = useSessionStore((s) => s.status);
  const covered = useCoverStore((s) => s.on);
  const elapsed = useElapsed(status?.state === 'live' ? status.since : null);
  const state = status?.state ?? 'idle';
  const [label, tone] =
    status?.error === 'reconnecting'
      ? ['RECONNECTING…', 'warn']
      : state === 'starting'
        ? ['CONNECTING…', 'warn']
        : state === 'stopping'
          ? ['ENDING…', 'muted']
          : state === 'live' && status?.streaming
            ? [`LIVE ${elapsed}`, 'live']
            : state === 'live'
              ? [`REC ${elapsed}`, 'live']
              : ['OFFLINE', 'muted'];
  return (
    <div className="flex items-center gap-1.5">
      <Pill label={label} tone={tone} pulse={state === 'live'} />
      {covered && <Pill label="COVERED" tone="warn" />}
    </div>
  );
}

function Pill({ label, tone, pulse }: { label: string; tone: string; pulse?: boolean }) {
  return (
    <div
      className={cn(
        'no-drag flex h-8 items-center gap-2 rounded-full border px-3 text-[11px] font-semibold tracking-wider tabular-nums',
        tone === 'live' && 'border-live/50 bg-live/15 text-live',
        tone === 'warn' && 'border-warn/50 bg-warn/15 text-warn',
        tone === 'muted' && 'border-line bg-white/[0.02] text-ink-3',
      )}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          tone === 'live' ? 'bg-live' : tone === 'warn' ? 'bg-warn' : 'bg-ink-3',
          pulse && 'animate-live',
        )}
      />
      {label}
    </div>
  );
}

/** Record to this computer, on its own or while streaming. */
export function RecordButton() {
  const recording = useSessionStore((s) => s.status?.recording ?? false);
  const start = useSessionStore((s) => s.start);
  const stop = useSessionStore((s) => s.stop);
  return recording ? (
    <Button icon={Square} onClick={() => void stop({ stream: false, record: true })}>
      Stop recording
    </Button>
  ) : (
    <Button icon={Circle} onClick={() => void start({ stream: false, record: true })}>
      Record
    </Button>
  );
}

/** End the stream (asks first: ending is for everyone watching). */
export async function endStream(): Promise<void> {
  const { recordingWithStream, status } = useSessionStore.getState();
  const recording = status?.recording ?? false;
  const ok = await askConfirm({
    title: 'End the stream?',
    body: !recording
      ? 'Your viewers see it end on every channel.'
      : recordingWithStream
        ? 'Your viewers see it end on every channel, and its recording is finished and saved.'
        : 'Your viewers see it end on every channel. The recording you started keeps going.',
    action: 'End stream',
  });
  if (ok) await useSessionStore.getState().stop({ stream: true, record: recordingWithStream });
}
