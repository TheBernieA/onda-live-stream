import { useEffect } from 'react';
import { Check, Circle, Radio, Square, X } from 'lucide-react';
import { Button } from '../components/Button';
import { Popover } from '../components/Popover';
import { PlatformMark } from '../components/PlatformMark';
import { Switch } from '../components/Switch';
import { cn } from '../lib/cn';
import { PLATFORMS, titleFits } from '../platforms/platforms';
import { usePrefsStore } from '../state/prefs';
import { useStreamKeysStore } from '../state/streamKeys';
import { useStudioStore } from '../state/studio';
import { endStream } from './SessionControls';
import { useSessionStore } from '../state/session';

interface PreflightCheck {
  ok: boolean;
  label: string;
  /** Advice only (going live doesn't need it). */
  advice?: boolean;
}

/** Pre-flight checks and the Go live button; while live, End stream. */
export function GoLive() {
  const streaming = useSessionStore((s) => s.status?.streaming ?? false);
  const start = useSessionStore((s) => s.start);
  if (streaming) {
    return (
      <Button
        variant="live"
        size="md"
        icon={Square}
        onClick={() => void endStream()}
        className="px-4"
      >
        End stream
      </Button>
    );
  }
  return <GoLivePopover start={start} />;
}

function GoLivePopover({
  start,
}: {
  start: (what: { stream: boolean; record: boolean }) => Promise<void>;
}) {
  const title = useStudioStore((s) => s.title);
  const destinations = useStudioStore((s) => s.destinations);
  const enabled = destinations.filter((d) => d.enabled);
  const record = usePrefsStore((s) => s.recordWhileStreaming);
  const setRecord = usePrefsStore((s) => s.setRecordWhileStreaming);
  const saved = useStreamKeysStore((s) => s.saved);
  const refreshKeys = useStreamKeysStore((s) => s.refresh);
  const ids = enabled.map((d) => d.id).join(',');
  useEffect(() => {
    void refreshKeys(ids ? ids.split(',') : []);
  }, [ids, refreshKeys]);
  const keyless = enabled.filter((d) => PLATFORMS[d.platform].server !== 'address' && !saved[d.id]);

  const titled = enabled.filter((d) => d.syncTitle).map((d) => d.platform);
  const keysCheck: PreflightCheck[] = enabled.length
    ? [
        {
          ok: keyless.length === 0,
          label: keyless.length
            ? `Add a stream key for ${keyless.map((d) => d.name).join(', ')}`
            : 'Stream keys saved',
        },
      ]
    : [];
  const checks: PreflightCheck[] = [
    {
      ok: enabled.length > 0,
      label: enabled.length
        ? `${enabled.length} destination${enabled.length > 1 ? 's' : ''} on`
        : 'Turn on at least one destination',
    },
    ...keysCheck,
    {
      ok: title.trim().length > 0,
      label: title.trim() ? 'Title set' : 'Add a live title (set it on each platform for now)',
      advice: true,
    },
    {
      ok: !titleFits(title, titled).some((f) => f.over),
      label: 'Title fits every platform',
      advice: true,
    },
  ];

  return (
    <Popover
      align="end"
      className="w-80 p-0"
      trigger={({ toggle }) => (
        <Button variant="live" size="md" icon={Radio} onClick={toggle} className="px-4">
          Go live
        </Button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <span className="text-[13px] font-semibold">Ready to go live?</span>
          </div>
          <ul className="flex flex-col gap-2 px-4 py-3">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center gap-2.5 text-[12.5px]">
                <span
                  className={cn(
                    'grid size-4.5 place-items-center rounded-full',
                    c.ok
                      ? 'bg-ok/15 text-ok'
                      : c.advice
                        ? 'bg-white/10 text-ink-3'
                        : 'bg-warn/15 text-warn',
                  )}
                >
                  {c.ok ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
                </span>
                <span className={c.ok ? 'text-ink-2' : 'text-ink'}>{c.label}</span>
              </li>
            ))}
          </ul>
          {enabled.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-4 pb-3">
              {enabled.map((d) => (
                <span
                  key={d.id}
                  className="flex items-center gap-1.5 rounded-full bg-white/[0.05] py-0.5 pr-2.5 pl-0.5 text-[11.5px]"
                >
                  <PlatformMark platform={d.platform} size={16} className="rounded-full" />
                  {d.name || PLATFORMS[d.platform].name}
                </span>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[12.5px]">
            <span className="flex items-center gap-2 text-ink-2">
              <Circle size={12} className="fill-live text-live" />
              Also record to this computer
            </span>
            <Switch
              size="sm"
              checked={record}
              label="Record while streaming"
              onChange={setRecord}
            />
          </div>
          <div className="border-t border-line p-3">
            <Button
              variant="live"
              size="lg"
              icon={Radio}
              className="w-full"
              disabled={!checks.every((c) => c.ok || c.advice)}
              onClick={() => {
                close();
                void start({ stream: true, record });
              }}
            >
              Start streaming
            </Button>
          </div>
        </div>
      )}
    </Popover>
  );
}
