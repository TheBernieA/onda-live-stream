import { Check } from 'lucide-react';
import { Badge } from '../components/Badge';
import { Row } from '../components/Field';
import { cn } from '../lib/cn';
import { ACCENTS, usePrefsStore, type AccentId } from '../state/prefs';
import { Card, PageHeader } from './parts';
import { COVER_SHORTCUT } from '../cover/CoverButton';

export function AppearanceSection() {
  const accent = usePrefsStore((s) => s.accent);
  const setAccent = usePrefsStore((s) => s.setAccent);
  return (
    <>
      <PageHeader title="Appearance">
        The colour for focus and selection. Live is always red, Preview green, warnings amber.
      </PageHeader>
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
                'overflow-hidden rounded-xl border text-left transition',
                accent === id ? 'border-white/40' : 'border-line hover:border-line-strong',
              )}
            >
              <div className="relative h-20 bg-raised">
                <span
                  className="absolute bottom-3 left-3 size-6 rounded-full"
                  style={{ background: a.color }}
                />
                {accent === id && (
                  <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-black/40">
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
  ['Cover / uncover Live', COVER_SHORTCUT],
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
