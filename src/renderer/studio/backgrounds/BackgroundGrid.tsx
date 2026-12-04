import { useState, type ReactNode } from 'react';
import { Ban, Check, ImagePlus } from 'lucide-react';
import type { MediaItem } from '../contract';
import { cn } from '../lib/cn';
import { useMediaItems, useMediaStore } from '../state/media';
import { BACKGROUND_PRESETS, PRESET_GROUPS } from './presets';
import { sameBackground, type SceneBackground } from './sceneBackground';
import { MediaThumb } from '../components/MediaThumb';

const isPicture = (m: MediaItem): boolean => m.kind === 'image' || m.kind === 'video';

/** The picker's tabs: Onda's groups, then the creator's own pictures. */
const TABS = [...PRESET_GROUPS, { id: 'yours', name: 'Yours' }] as const;
type TabId = (typeof TABS)[number]['id'];

/** The tab that holds a choice, so the picker opens where the current one is. */
function tabOf(bg: SceneBackground): TabId {
  if (bg.kind === 'media') return 'yours';
  if (bg.kind === 'preset') {
    const preset = BACKGROUND_PRESETS.find((p) => p.id === bg.id);
    if (preset) return preset.group;
  }
  return PRESET_GROUPS[0].id;
}

/**
 * Pick a picture, by tab: Rooms, Scenery, Graphics (Onda's), or Yours (from Media, or a new one:
 * the file picker; what it adds is chosen). Every tab starts with "none". Scene backgrounds and
 * the cover pick with it.
 */
export function BackgroundGrid({
  value,
  onChange,
  noneLabel = 'None',
  columns = 2,
}: {
  value: SceneBackground;
  onChange: (bg: SceneBackground) => void;
  noneLabel?: string;
  columns?: 2 | 3;
}) {
  const [tab, setTab] = useState<TabId>(() => tabOf(value));
  const media = useMediaItems();
  const pick = useMediaStore((s) => s.pick);

  const addOwn = async (): Promise<void> => {
    const added = (await pick()).find(isPicture);
    if (added) onChange({ kind: 'media', mediaId: added.id });
  };
  const tile = (bg: SceneBackground, label: string, body: ReactNode, key: string) => (
    <Tile key={key} label={label} on={sameBackground(value, bg)} onClick={() => onChange(bg)}>
      {body}
    </Tile>
  );

  return (
    <div className="flex flex-col gap-2.5">
      <div role="tablist" aria-label="Backgrounds" className="flex gap-3 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              '-mb-px border-b-2 pb-1.5 text-[12px] font-medium transition',
              tab === t.id
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-3 hover:text-ink',
            )}
          >
            {t.name}
          </button>
        ))}
      </div>
      <ul
        role="tabpanel"
        className={cn('grid gap-2', columns === 2 ? 'grid-cols-2' : 'grid-cols-3')}
      >
        {tile(
          { kind: 'none' },
          noneLabel,
          <span className="grid size-full place-items-center bg-raised">
            <Ban size={16} className="text-ink-3" />
          </span>,
          'none',
        )}
        {tab === 'yours' ? (
          <>
            {media
              .filter(isPicture)
              .map((m) =>
                tile({ kind: 'media', mediaId: m.id }, m.name, <MediaThumb m={m} />, m.id),
              )}
            <li>
              <button
                type="button"
                onClick={() => void addOwn()}
                className="flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-[11px] text-ink-3 transition hover:border-accent/60 hover:text-ink"
              >
                <ImagePlus size={15} />
                Add a picture or video
              </button>
            </li>
          </>
        ) : (
          BACKGROUND_PRESETS.filter((p) => p.group === tab).map((p) =>
            tile(
              { kind: 'preset', id: p.id },
              p.name,
              <img
                src={p.url}
                alt=""
                decoding="async"
                className="size-full object-cover"
                draggable={false}
              />,
              p.id,
            ),
          )
        )}
      </ul>
    </div>
  );
}

function Tile({
  label,
  on,
  onClick,
  children,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        aria-label={label}
        onClick={onClick}
        className={cn(
          'group relative block aspect-video w-full overflow-hidden rounded-lg bg-black ring-1 transition',
          on ? 'ring-2 ring-accent' : 'ring-line hover:ring-line-strong',
        )}
      >
        {children}
        <span
          className={cn(
            'absolute inset-x-0 bottom-0 truncate bg-black/65 px-1.5 py-0.5 text-left text-[10.5px] text-white transition-opacity',
            on
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
          )}
        >
          {label}
        </span>
        {on && (
          <span className="bg-accent absolute top-1 right-1 grid size-4 place-items-center rounded-full text-(--accent-ink)">
            <Check size={10} strokeWidth={3} />
          </span>
        )}
      </button>
    </li>
  );
}
