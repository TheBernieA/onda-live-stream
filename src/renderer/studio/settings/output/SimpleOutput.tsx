import { performanceProfile, type PerformanceMode } from '../../../../engine/performance';
import type { StreamSettings } from '../../../../engine/types';
import { Row } from '../../components/Field';
import { Switch } from '../../components/Switch';
import { cn } from '../../lib/cn';
import { usePrefsStore } from '../../state/prefs';
import { Card } from '../parts';

const MODES: {
  id: Exclude<StreamSettings['performance'], 'custom'>;
  name: string;
  blurb: string;
}[] = [
  { id: 'auto', name: 'Auto', blurb: 'Chosen for this computer' },
  { id: 'light', name: 'Light', blurb: 'Older laptops, weak uploads' },
  { id: 'balanced', name: 'Balanced', blurb: 'Sharp and steady' },
  { id: 'quality', name: 'Quality', blurb: 'Full HD for strong machines' },
];

function spec(m: (typeof MODES)[number]['id']): [string, string] {
  if (m === 'auto') return ['Light, Balanced', 'or Quality'];
  const p = performanceProfile(m satisfies PerformanceMode);
  return [
    `${p.height}p${p.fps} · ${(p.videoKbps / 1000).toFixed(1)} Mb/s`,
    `${p.audioKbps} kb/s audio`,
  ];
}

/** One choice decides size, frame rate, bitrates and encoder effort. */
export function SimpleOutput() {
  const performance = usePrefsStore((s) => s.performance);
  const setPerformance = usePrefsStore((s) => s.setPerformance);
  const record = usePrefsStore((s) => s.recordWhileStreaming);
  const setRecord = usePrefsStore((s) => s.setRecordWhileStreaming);
  return (
    <>
      <div role="radiogroup" aria-label="Performance" className="mb-4 grid grid-cols-4 gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={performance === m.id}
            onClick={() => setPerformance(m.id)}
            className={cn(
              'rounded-2xl border p-4 text-left transition',
              performance === m.id
                ? 'border-accent/70 bg-accent/10 ring-3 ring-accent/10'
                : 'border-line bg-panel hover:border-line-strong',
            )}
          >
            <div className="text-[14px] font-semibold">{m.name}</div>
            <div className="mt-0.5 text-[12px] text-ink-3">{m.blurb}</div>
            <div className="mt-3 font-mono text-[10.5px] leading-relaxed text-ink-2">
              {spec(m.id).map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          </button>
        ))}
      </div>
      <Card>
        <Row
          label="Record while streaming"
          hint="Keep a copy on this computer every time you go live (MP4)."
        >
          <Switch checked={record} label="Record while streaming" onChange={setRecord} />
        </Row>
        <AutoLightenRow />
      </Card>
    </>
  );
}

/** Lighten the stream by itself when this computer can't keep up (off by default). */
export function AutoLightenRow() {
  const on = usePrefsStore((s) => s.autoLighten);
  const set = usePrefsStore((s) => s.setAutoLighten);
  return (
    <Row
      label="Lighten the stream when this computer can’t keep up"
      hint="If the stream still stutters 30 seconds after the warning, Onda switches to the next lighter mode by itself, and back up once the computer has kept up for 2 minutes (each change is a 2–3 second pause for viewers, at most one a minute). Your settings stay as they are. Off: Onda warns and offers, and you choose."
    >
      <Switch checked={on} label="Lighten the stream by itself" onChange={set} />
    </Row>
  );
}
