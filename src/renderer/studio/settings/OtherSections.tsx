import { Check } from 'lucide-react';
import { Badge } from '../components/Badge';
import { Row } from '../components/Field';
import { Segmented } from '../components/Segmented';
import { cn } from '../lib/cn';
import { ACCENTS, usePrefsStore, type AccentId } from '../state/prefs';
import { Card, PageHeader } from './parts';

export function AudioSection() {
  const audioKbps = usePrefsStore((s) => s.quality.audioKbps);
  const setQuality = usePrefsStore((s) => s.setQuality);
  return (
    <>
      <PageHeader title="Audio">
        Sound goes out as AAC at 48 kHz stereo, kept in step with the picture. Levels and processing
        live in the studio’s audio mixer.
      </PageHeader>
      <Card>
        <Row
          label="Audio bitrate"
          hint="160 kb/s is clear for voice and music; 192 for music-first streams."
        >
          <Segmented
            label="Audio bitrate"
            value={audioKbps}
            options={[
              { value: 128, label: '128' },
              { value: 160, label: '160' },
              { value: 192, label: '192' },
            ]}
            onChange={(v) => setQuality({ audioKbps: v })}
          />
        </Row>
        <Row label="Sample rate" hint="What every platform expects.">
          <span className="font-mono text-xs text-ink-2">48 kHz · stereo</span>
        </Row>
        <Row
          label="Silence warning"
          hint="Onda tells you if you’re live but nothing has been heard for 15 seconds."
        >
          <Badge tone="ok">On</Badge>
        </Row>
      </Card>
    </>
  );
}

export function AppearanceSection() {
  const accent = usePrefsStore((s) => s.accent);
  const setAccent = usePrefsStore((s) => s.setAccent);
  return (
    <>
      <PageHeader title="Appearance">The colour that runs through the studio.</PageHeader>
      <div role="radiogroup" aria-label="Accent" className="grid grid-cols-4 gap-3">
        {(Object.keys(ACCENTS) as AccentId[]).map((id) => {
          const a = ACCENTS[id];
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={accent === id}
              onClick={() => setAccent(id)}
              className={cn(
                'overflow-hidden rounded-2xl border text-left transition',
                accent === id ? 'border-white/40' : 'border-line hover:border-line-strong',
              )}
            >
              <div
                className="relative h-20"
                style={{ background: `linear-gradient(135deg, ${a.from}, ${a.to})` }}
              >
                {accent === id && (
                  <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-black/40 backdrop-blur">
                    <Check size={14} />
                  </span>
                )}
              </div>
              <div className="bg-panel px-3 py-2.5 text-[13px] font-medium">{a.name}</div>
            </button>
          );
        })}
      </div>
    </>
  );
}

const SHORTCUTS = [
  ['Go live / end stream', '⌘ ⇧ L'],
  ['Start / stop recording', '⌘ ⇧ R'],
  ['Mute microphone', '⌘ ⇧ M'],
  ['Next scene', '⌘ →'],
  ['Save replay', '⌘ ⇧ S'],
];

export function ShortcutsSection() {
  return (
    <>
      <PageHeader title="Shortcuts">
        Keyboard shortcuts, Stream Deck and MIDI controllers. You’ll be able to change every one.{' '}
        <Badge>Soon</Badge>
      </PageHeader>
      <Card>
        {SHORTCUTS.map(([what, keys]) => (
          <Row key={what} label={what}>
            <kbd className="rounded-md border border-line-strong bg-raised px-2 py-0.5 font-mono text-[11px] text-ink-3">
              {keys}
            </kbd>
          </Row>
        ))}
      </Card>
    </>
  );
}

export function AboutSection() {
  return (
    <>
      <PageHeader title="About Onda" />
      <Card>
        <Row label="Version">
          <span className="font-mono text-xs text-ink-2">{__APP_VERSION__}</span>
        </Row>
        <Row
          label="Engine"
          hint="GPU-first H.264 encoding, adaptive bitrate, automatic reconnects. Proven in Lampstand."
        >
          <Badge tone="ok">Ready</Badge>
        </Row>
        <Row
          label="ffmpeg"
          hint="Onda runs ffmpeg as a separate program. Its licence and source are shipped beside it."
        >
          <span className="text-xs text-ink-3">GPL</span>
        </Row>
      </Card>
    </>
  );
}
