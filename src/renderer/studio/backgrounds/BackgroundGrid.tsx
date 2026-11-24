import { useEffect, type ReactNode } from 'react';
import { Ban, Check, ImagePlus } from 'lucide-react';
import { mediaUrl, type MediaItem } from '../../../electron/mediaTypes';
import { cn } from '../lib/cn';
import { useMediaStore } from '../state/media';
import { BACKGROUND_PRESETS } from './presets';
import { sameBackground, type SceneBackground } from './sceneBackground';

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
  const media = useMediaStore((s) => s.items);
  const load = useMediaStore((s) => s.load);
  const pick = useMediaStore((s) => s.pick);
  useEffect(() => {
    void load();
  }, [load]);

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
    <ul className="grid grid-cols-3 gap-1.5">
      {tile(
        { kind: 'none' },
        noneLabel,
        <span className="grid size-full place-items-center bg-[radial-gradient(80%_60%_at_20%_10%,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_60%)]">
          <Ban size={14} className="text-ink-3" />
        </span>,
        'none',
      )}
      {BACKGROUND_PRESETS.map((p) =>
        tile(
          { kind: 'preset', id: p.id },
          p.name,
          <img src={p.url} alt="" className="size-full object-cover" draggable={false} />,
          p.id,
        ),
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
          <span className="accent-gradient absolute top-1 right-1 grid size-4 place-items-center rounded-full text-white">
            <Check size={10} strokeWidth={3} />
          </span>
        )}
      </button>
    </li>
  );
}

function MediaThumb({ m }: { m: MediaItem }) {
  const src = mediaUrl(m.id);
  return m.kind === 'video' ? (
    <video src={`${src}#t=1`} preload="metadata" muted className="size-full object-cover" />
  ) : (
    <img src={src} alt="" className="size-full object-cover" draggable={false} />
  );
}
