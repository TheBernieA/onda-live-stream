import type { ReactNode } from 'react';
import { Ban, Check, ImagePlus } from 'lucide-react';
import type { MediaItem } from '../contract';
import { cn } from '../lib/cn';
import { useMediaItems, useMediaStore } from '../state/media';
import { BACKGROUND_PRESETS, PRESET_GROUPS } from './presets';
import { SectionLabel } from '../components/SectionLabel';
import { sameBackground, type SceneBackground } from './sceneBackground';
import { MediaThumb } from '../components/MediaThumb';

const isPicture = (m: MediaItem): boolean => m.kind === 'image' || m.kind === 'video';

/**
 * Pick a picture: none, one of Onda's, one from Media, or a new one of your own (the file
 * picker; what it adds is chosen). Scene backgrounds and the cover pick with it.
 */
export function BackgroundGrid({
  value,
  onChange,
  noneLabel = 'None',
}: {
  value: SceneBackground;
  onChange: (bg: SceneBackground) => void;
  noneLabel?: string;
}) {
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
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-3 gap-1.5">
        {tile(
          { kind: 'none' },
          noneLabel,
          <span className="grid size-full place-items-center bg-[radial-gradient(80%_60%_at_20%_10%,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_60%)]">
            <Ban size={14} className="text-ink-3" />
          </span>,
          'none',
        )}
        {media
          .filter(isPicture)
          .map((m) => tile({ kind: 'media', mediaId: m.id }, m.name, <MediaThumb m={m} />, m.id))}
        <li>
          <button
            type="button"
            onClick={() => void addOwn()}
            className="flex aspect-video w-full flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-line-strong text-[10.5px] text-ink-3 transition hover:border-accent/60 hover:text-ink"
          >
            <ImagePlus size={14} />
            Your own
          </button>
        </li>
      </ul>
      {PRESET_GROUPS.map((g) => (
        <section key={g.id} className="flex flex-col gap-1.5">
          <SectionLabel as="h4">{g.name}</SectionLabel>
          <ul className="grid grid-cols-3 gap-1.5">
            {BACKGROUND_PRESETS.filter((p) => p.group === g.id).map((p) =>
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
            )}
          </ul>
        </section>
      ))}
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
        data-tip={label}
        onClick={onClick}
        className={cn(
          'relative block aspect-video w-full overflow-hidden rounded-lg bg-black ring-1 transition',
          on ? 'ring-2 ring-accent' : 'ring-line hover:ring-line-strong',
        )}
      >
        {children}
        {on && (
          <span className="bg-accent absolute top-1 right-1 grid size-4 place-items-center rounded-full text-(--accent-ink)">
            <Check size={10} strokeWidth={3} />
          </span>
        )}
      </button>
    </li>
  );
}
