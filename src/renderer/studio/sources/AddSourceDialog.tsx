import { useMemo, useState } from 'react';
import { ArrowRight, Check, Layers, Search, type LucideIcon } from 'lucide-react';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { cn } from '../lib/cn';
import { sceneFor } from '../scenes/sceneModel';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import {
  SOURCE_GROUPS,
  SOURCE_KINDS,
  SYSTEMS_LABEL,
  TAGLINE,
  isAvailable,
  type SourceKind,
} from './catalog';

/**
 * Sources › Add source: a search box over every kind of source in groups of cards; the one
 * picked is described on the right; OK (or a double click) opens where it's set up.
 */
export function AddSourceDialog() {
  const state = useUiStore((s) => s.sourcePicker);
  const close = useUiStore((s) => s.closeSourcePicker);
  if (!state) return null;
  return <Picker key={state.kind ?? 'none'} initial={state.kind} onClose={close} />;
}

function Picker({ initial, onClose }: { initial: string | undefined; onClose: () => void }) {
  const [selected, setSelected] = useState<string | undefined>(initial);
  const [query, setQuery] = useState('');
  const kind = SOURCE_KINDS.find((k) => k.id === selected);
  const studioMode = useStudioStore((s) => s.studioMode);
  const scene = useStudioStore((s) => s.scenes.find((x) => x.id === sceneFor(s, 'edit')));
  const openDrawer = useUiStore((s) => s.openDrawer);
  const openSettings = useUiStore((s) => s.openSettings);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SOURCE_GROUPS;
    const hit = (k: SourceKind): boolean =>
      [k.name, TAGLINE[k.id] ?? '', k.summary].some((t) => t.toLowerCase().includes(q));
    return SOURCE_GROUPS.map((g) => ({ ...g, kinds: g.kinds.filter(hit) })).filter(
      (g) => g.kinds.length > 0,
    );
  }, [query]);

  /** Where the source is set up: its side panel, or Settings. False when it's not here yet. */
  const go = (k: SourceKind | undefined): boolean => {
    if (k?.opens) openDrawer(k.opens);
    else if (k?.settings) openSettings(k.settings);
    else return false;
    onClose();
    return true;
  };

  return (
    <Modal
      title="Add source"
      subtitle={
        <>
          To {studioMode ? 'the Preview scene' : 'the scene'}{' '}
          <span className="text-ink-2">{scene?.name}</span>
        </>
      }
      onClose={onClose}
      width="w-[1040px]"
      footer={
        <>
          <span className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!kind || !isAvailable(kind)}
            onClick={() => void go(kind)}
            data-tip={kind && !isAvailable(kind) ? 'Coming soon' : undefined}
          >
            OK
          </Button>
        </>
      }
    >
      <div className="grid h-[min(600px,68vh)] grid-cols-[minmax(0,1fr)_320px] overflow-hidden rounded-xl border border-line">
        <div className="flex min-h-0 flex-col bg-bg/40">
          <div className="border-b border-line p-3">
            <label className="flex h-10 items-center gap-2.5 rounded-lg border border-line bg-raised px-3 focus-within:border-accent/60">
              <Search size={16} className="shrink-0 text-ink-3" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search sources"
                aria-label="Search sources"
                className="no-drag min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-ink-3"
              />
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {groups.length === 0 && (
              <p className="px-1 py-6 text-center text-[13px] text-ink-3">
                No source matches “{query.trim()}”.
              </p>
            )}
            {groups.map((g) => (
              <section key={g.label} className="mb-5 last:mb-0">
                <h3 className="mb-2 px-1 text-[12.5px] font-semibold text-ink-2">{g.label}</h3>
                <ul className="grid grid-cols-3 gap-1.5">
                  {g.kinds.map((k) => (
                    <li key={k.id}>
                      <Card
                        kind={k}
                        on={k.id === selected}
                        onSelect={() => setSelected(k.id)}
                        onOpen={() => go(k)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
        <Details kind={kind} onClose={onClose} />
      </div>
    </Modal>
  );
}

function Card({
  kind,
  on,
  onSelect,
  onOpen,
}: {
  kind: SourceKind;
  on: boolean;
  onSelect: () => void;
  onOpen: () => void;
}) {
  const ready = isAvailable(kind);
  return (
    <button
      type="button"
      onClick={onSelect}
      onDoubleClick={onOpen}
      aria-pressed={on}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition',
        on
          ? 'border-accent/50 bg-accent/[0.09]'
          : 'border-transparent hover:border-line hover:bg-white/[0.04]',
      )}
    >
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-full',
          on ? 'bg-accent/20 text-accent' : 'bg-white/[0.06] text-ink-2',
        )}
      >
        <kind.icon size={18} strokeWidth={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block truncate text-[13px] font-semibold',
            on ? 'text-ink' : ready ? 'text-ink' : 'text-ink-2',
          )}
        >
          {kind.name}
        </span>
        <span className="block truncate text-[11.5px] text-ink-3">
          {ready ? (TAGLINE[kind.id] ?? kind.summary) : `Soon · ${TAGLINE[kind.id] ?? ''}`}
        </span>
      </span>
    </button>
  );
}

function Details({ kind, onClose }: { kind: SourceKind | undefined; onClose: () => void }) {
  const openSettings = useUiStore((s) => s.openSettings);
  if (!kind) {
    return (
      <div className="flex flex-col items-center justify-center border-l border-line p-6 text-center">
        <span className="mb-4 grid size-14 place-items-center rounded-2xl border border-line-strong bg-raised">
          <Layers size={24} />
        </span>
        <div className="text-[15px] font-semibold">Pick a source</div>
        <p className="mt-1.5 max-w-60 text-xs leading-relaxed text-ink-3">
          Cameras, screens, sound, media and Onda’s own graphics. Click one to see what it does.
        </p>
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-col overflow-y-auto border-l border-line p-5">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[18px] leading-tight font-semibold">{kind.name}</h3>
        {isAvailable(kind) ? <Badge tone="ok">Available</Badge> : <Badge>Soon</Badge>}
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{kind.summary}</p>
      <Illustration icon={kind.icon} place={PLACE[kind.id] ?? 'center'} />
      <ul className="mt-4 flex flex-col gap-2">
        {kind.details.map((d) => (
          <li key={d} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-3">
            <Check size={14} className="mt-0.5 shrink-0 text-accent" />
            {d}
          </li>
        ))}
      </ul>
      <div className="mt-auto flex items-center justify-between pt-4 text-[11.5px] text-ink-3">
        {SYSTEMS_LABEL[kind.systems]}
        {(kind.id === 'phone' || kind.id === 'camera') && (
          <button
            type="button"
            onClick={() => {
              onClose();
              openSettings('cameras');
            }}
            className="flex items-center gap-1 text-accent hover:underline"
          >
            Camera setup <ArrowRight size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

/** Where a kind sits on the picture, for its small illustration. */
type Place = 'full' | 'corner' | 'center' | 'lower' | 'sound';

const PLACE: Readonly<Record<string, Place>> = {
  camera: 'corner',
  phone: 'corner',
  guest: 'corner',
  ndi: 'corner',
  'texture-share': 'corner',
  screen: 'full',
  'screen-region': 'center',
  window: 'center',
  game: 'full',
  web: 'center',
  'audio-input': 'sound',
  'desktop-audio': 'sound',
  'app-audio': 'sound',
  playlist: 'sound',
  visualizer: 'lower',
  video: 'full',
  image: 'full',
  slideshow: 'full',
  color: 'full',
  'background-template': 'full',
  text: 'center',
  'text-template': 'lower',
  stickers: 'corner',
  'chat-overlay': 'corner',
  clock: 'corner',
  goals: 'corner',
};

const BOX: Record<Exclude<Place, 'sound'>, string> = {
  full: 'inset-[6%]',
  corner: 'top-[8%] right-[6%] h-[38%] w-[34%]',
  center: 'top-[18%] left-[20%] h-[56%] w-[60%]',
  lower: 'bottom-[8%] left-[6%] h-[18%] w-[70%]',
};

/** The picture with this source's place on it marked (a sound has none: it's heard). */
function Illustration({ icon: Icon, place }: { icon: LucideIcon; place: Place }) {
  return (
    <div
      aria-hidden
      className="relative mt-4 aspect-video w-full overflow-hidden rounded-lg border border-line-strong bg-black/50"
    >
      <div className="absolute inset-x-[6%] top-[8%] h-[2px] rounded bg-white/[0.06]" />
      {place === 'sound' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          <Icon size={26} className="text-accent" />
          <div className="flex h-6 items-end gap-[3px]">
            {[40, 75, 55, 95, 60, 80, 45, 70, 35].map((h, i) => (
              <span
                key={i}
                className="w-[4px] rounded-sm bg-accent/60"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
          <span className="text-[10.5px] text-ink-3">Heard, not seen</span>
        </div>
      ) : (
        <div
          className={cn(
            'absolute grid place-items-center rounded-md border-2 border-accent/70 bg-accent/[0.12]',
            BOX[place],
          )}
        >
          <Icon size={22} className="text-accent" />
        </div>
      )}
    </div>
  );
}
