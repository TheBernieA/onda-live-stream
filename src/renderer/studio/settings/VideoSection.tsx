import { performanceProfile, type PerformanceMode } from '../../../engine/performance';
import { recommendedKbps, type StreamSettings } from '../../../engine/types';
import { Button } from '../components/Button';
import { Row } from '../components/Field';
import { Segmented } from '../components/Segmented';
import { Slider } from '../components/Slider';
import { Switch } from '../components/Switch';
import { cn } from '../lib/cn';
import { usePrefsStore } from '../state/prefs';
import { Card, PageHeader } from './parts';

type Mode = StreamSettings['performance'];

const MODES: { id: Mode; name: string; blurb: string }[] = [
  { id: 'auto', name: 'Auto', blurb: 'Chosen for this computer' },
  { id: 'light', name: 'Light', blurb: 'Older laptops, weak uploads' },
  { id: 'balanced', name: 'Balanced', blurb: 'Sharp and steady' },
  { id: 'quality', name: 'Quality', blurb: 'Full HD for strong machines' },
  { id: 'custom', name: 'Custom', blurb: 'Set everything yourself' },
];

const isPreset = (m: Mode): m is PerformanceMode =>
  m === 'light' || m === 'balanced' || m === 'quality';

function spec(m: Mode): string {
  if (!isPreset(m)) return m === 'auto' ? 'Light, Balanced or Quality' : 'Your settings';
  const p = performanceProfile(m);
  return `${p.height}p${p.fps} · ${(p.videoKbps / 1000).toFixed(1)} Mb/s`;
}

export function VideoSection() {
  const performance = usePrefsStore((s) => s.performance);
  const quality = usePrefsStore((s) => s.quality);
  const setPerformance = usePrefsStore((s) => s.setPerformance);
  const setQuality = usePrefsStore((s) => s.setQuality);
  const recordWhileStreaming = usePrefsStore((s) => s.recordWhileStreaming);
  const setRecord = usePrefsStore((s) => s.setRecordWhileStreaming);
  const recommended = recommendedKbps(quality.height, quality.fps);

  return (
    <>
      <PageHeader title="Video">
        How hard the stream works your computer. Whatever you pick, Onda lowers the bitrate by
        itself when your upload struggles and climbs back when it recovers.
      </PageHeader>
      <div role="radiogroup" aria-label="Performance" className="mb-4 grid grid-cols-5 gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={performance === m.id}
            onClick={() => setPerformance(m.id)}
            className={cn(
              'rounded-2xl border p-3.5 text-left transition',
              performance === m.id
                ? 'border-accent/70 bg-accent/10 ring-3 ring-accent/10'
                : 'border-line bg-panel hover:border-line-strong',
            )}
          >
            <div className="text-[13.5px] font-semibold">{m.name}</div>
            <div className="mt-0.5 text-[11.5px] text-ink-3">{m.blurb}</div>
            <div className="mt-2.5 font-mono text-[10.5px] text-ink-2">{spec(m.id)}</div>
          </button>
        ))}
      </div>
      {performance === 'custom' && (
        <Card title="Custom">
          <Row label="Resolution">
            <Segmented
              label="Resolution"
              value={quality.height}
              options={[
                { value: 540, label: '540p' },
                { value: 720, label: '720p' },
                { value: 1080, label: '1080p' },
              ]}
              onChange={(height) => setQuality({ height })}
            />
          </Row>
          <Row label="Frame rate">
            <Segmented
              label="Frame rate"
              value={quality.fps}
              options={[
                { value: 30, label: '30 fps' },
                { value: 60, label: '60 fps' },
              ]}
              onChange={(fps) => setQuality({ fps })}
            />
          </Row>
          <div className="py-4">
            <Slider
              label="Video bitrate"
              value={quality.videoKbps}
              min={800}
              max={20000}
              step={100}
              format={(v) => `${(v / 1000).toFixed(1)} Mb/s`}
              onChange={(videoKbps) => setQuality({ videoKbps })}
            />
            <div className="mt-2 flex items-center justify-between text-xs text-ink-3">
              Recommended for {quality.height}p{quality.fps}: {(recommended / 1000).toFixed(1)} Mb/s
              {quality.videoKbps !== recommended && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setQuality({ videoKbps: recommended })}
                >
                  Use recommended
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}
      <Card title="Recording">
        <Row
          label="Record while streaming"
          hint="Keep a copy on this computer every time you go live (MP4)."
        >
          <Switch
            checked={recordWhileStreaming}
            label="Record while streaming"
            onChange={setRecord}
          />
        </Row>
      </Card>
    </>
  );
}
