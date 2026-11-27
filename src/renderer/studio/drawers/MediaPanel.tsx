import { useState, type DragEvent } from 'react';
import {
  Eye,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Square,
  Trash,
  Upload,
  Wallpaper,
  type LucideIcon,
} from 'lucide-react';
import { useChooseBackground } from '../backgrounds/useChooseBackground';
import { type MediaItem, type MediaKind } from '../contract';
import { IconButton } from '../components/Button';
import { Segmented } from '../components/Segmented';
import { cn } from '../lib/cn';
import { cornerPlacement, type MediaSceneItem } from '../scenes/sceneItems';
import { sceneFor, type StageTarget } from '../scenes/sceneModel';
import { usePlaceItem } from '../scenes/usePlaceItem';
import { removeMediaFile } from '../state/deletions';
import { useMediaItems, useMediaStore } from '../state/media';
import { usePlayerStore } from '../state/player';
import { useStudioStore } from '../state/studio';
import { DrawerFrame } from './Drawer';
import { fileSize } from '../lib/format';
import { MediaThumb } from '../components/MediaThumb';

type Filter = 'all' | MediaKind;

/**
 * Media: the creator's videos, sounds and pictures, ready to preview, send live, or use as the
 * background of the scene being edited.
 */
export function MediaPanel() {
  const items = useMediaItems();
  const pick = useMediaStore((s) => s.pick);
  const addFiles = useMediaStore((s) => s.addFiles);
  const [filter, setFilter] = useState<Filter>('all');
  const [over, setOver] = useState(false);

  const shown = filter === 'all' ? items : items.filter((i) => i.kind === filter);
  const drop = (e: DragEvent): void => {
    e.preventDefault();
    setOver(false);
    void addFiles([...e.dataTransfer.files]);
  };

  return (
    <DrawerFrame
      title="Media"
      actions={<IconButton icon={Plus} label="Add media" size="sm" onClick={() => void pick()} />}
      footer={<NowPlaying />}
    >
      <div
        className={cn('flex min-h-full flex-col gap-3 p-3 transition', over && 'bg-accent/[0.06]')}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={drop}
      >
        <Segmented
          label="Show"
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'video', label: 'Video' },
            { value: 'audio', label: 'Audio' },
            { value: 'image', label: 'Pictures' },
          ]}
        />
        {items.length === 0 ? (
          <button
            type="button"
            onClick={() => void pick()}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-10 text-center transition',
              over ? 'border-accent bg-accent/10' : 'border-line-strong hover:border-accent/50',
            )}
          >
            <span className="grid size-11 place-items-center rounded-xl bg-raised">
              <Upload size={19} />
            </span>
            <span className="text-[13px] font-medium">Add videos, music and pictures</span>
            <span className="text-[11.5px] text-ink-3">
              Drop files here or click to choose. They stay where they are on your computer.
            </span>
          </button>
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {shown.map((m) => (
              <MediaCard key={m.id} m={m} />
            ))}
          </ul>
        )}
        {items.length > 0 && shown.length === 0 && (
          <p className="py-6 text-center text-xs text-ink-3">Nothing here yet.</p>
        )}
      </div>
    </DrawerFrame>
  );
}

function MediaCard({ m }: { m: MediaItem }) {
  const studioMode = useStudioStore((s) => s.studioMode);
  const placeItem = usePlaceItem();
  const play = usePlayerStore((s) => s.play);
  const playing = usePlayerStore((s) => s.mediaId === m.id && s.playing);
  const editScene = useStudioStore((s) => sceneFor(s, 'edit'));
  const isBackground = useStudioStore((s) => {
    const bg = s.backgrounds[sceneFor(s, 'edit')];
    return bg?.kind === 'media' && bg.mediaId === m.id;
  });
  const chooseBackground = useChooseBackground();
  const toggleBackground = (): void =>
    chooseBackground(
      editScene,
      isBackground ? { kind: 'none' } : { kind: 'media', mediaId: m.id },
      true,
    );

  const place = (to: StageTarget): void => {
    const kind = m.kind;
    if (kind === 'audio') return;
    placeItem(to, (inScene) => {
      const item: MediaSceneItem = {
        id: crypto.randomUUID(),
        type: 'media',
        mediaId: m.id,
        kind,
        name: m.name,
        aspect: kind === 'video' ? 9 / 16 : 0.75,
        loop: true,
        muted: false,
        visible: true,
        placement: cornerPlacement(inScene),
      };
      return item;
    });
  };

  return (
    <li className="group surface-raised overflow-hidden rounded-xl">
      <div className="relative aspect-video bg-black/40">
        <MediaThumb m={m} />
        <span className="absolute top-1 left-1 rounded-[5px] bg-black/60 px-1 py-px text-[9.5px] font-semibold text-ink-2">
          {KIND_BADGE[m.kind]}
        </span>
        {isBackground && (
          <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded-[5px] bg-accent px-1 py-px text-[9.5px] font-semibold text-(--accent-ink)">
            <Wallpaper size={9} /> Background
          </span>
        )}
        <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/55 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
          {m.kind === 'audio' ? (
            <CardAction
              icon={playing ? Pause : Play}
              label={playing ? 'Pause' : 'Play in the background'}
              onClick={() => play(m.id)}
              tone="live"
            />
          ) : (
            <>
              {studioMode && (
                <CardAction icon={Eye} label="Preview" onClick={() => place('edit')} />
              )}
              <CardAction
                icon={Radio}
                label={studioMode ? 'Send live' : 'Add to the picture'}
                onClick={() => place('live')}
                tone="live"
              />
              <CardAction
                icon={Wallpaper}
                label={
                  isBackground ? 'Clear the scene’s background' : 'Use as the scene’s background'
                }
                onClick={toggleBackground}
                tone={isBackground ? 'on' : 'plain'}
              />
            </>
          )}
        </div>
        <button
          type="button"
          aria-label={`Remove ${m.name}`}
          data-tip="Remove from media"
          onClick={() => void removeMediaFile(m.id)}
          className="absolute top-1 right-1 grid size-6 place-items-center rounded-md bg-black/60 text-ink-2 opacity-0 transition group-hover:opacity-100 hover:text-live"
        >
          <Trash size={12} />
        </button>
        {playing && <span className="absolute right-1 bottom-1 size-2 rounded-full bg-ok" />}
      </div>
      <div className="px-2 py-1.5">
        <div className="truncate text-[11.5px] font-medium" data-tip={m.name}>
          {m.name}
        </div>
        <div className="text-[10.5px] text-ink-3">{fileSize(m.size)}</div>
      </div>
    </li>
  );
}

/** An action over a card's picture (on hover): an icon, its label as the tooltip. */
function CardAction({
  icon: Icon,
  label,
  onClick,
  tone = 'plain',
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  tone?: 'plain' | 'live' | 'on';
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      onClick={onClick}
      className={cn(
        'grid size-8 place-items-center rounded-lg shadow transition',
        tone === 'live' && 'bg-live text-white hover:bg-live-hover',
        tone === 'on' && 'bg-accent text-(--accent-ink) hover:brightness-110',
        tone === 'plain' && 'bg-white/90 text-black hover:bg-white',
      )}
    >
      <Icon size={14} />
    </button>
  );
}

/** The background track: what's playing, play/pause, loop, volume, stop. */
function NowPlaying() {
  const mediaId = usePlayerStore((s) => s.mediaId);
  const playing = usePlayerStore((s) => s.playing);
  const loop = usePlayerStore((s) => s.loop);
  const volume = usePlayerStore((s) => s.volume);
  const toggle = usePlayerStore((s) => s.toggle);
  const stop = usePlayerStore((s) => s.stop);
  const setLoop = usePlayerStore((s) => s.setLoop);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const name = useMediaStore((s) => s.items.find((i) => i.id === mediaId)?.name);
  if (!mediaId) return null;
  return (
    <div className="shrink-0 border-t border-line bg-black/20 px-3 py-2.5">
      <div className="mb-2 flex items-center gap-2">
        <span className={cn('size-1.5 rounded-full', playing ? 'bg-ok' : 'bg-ink-3')} />
        <span className="truncate text-[12px] font-medium">{name ?? 'Background audio'}</span>
      </div>
      <div className="flex items-center gap-1">
        <IconButton
          icon={playing ? Pause : Play}
          label={playing ? 'Pause' : 'Play'}
          size="sm"
          onClick={toggle}
        />
        <IconButton icon={Square} label="Stop" size="sm" onClick={stop} />
        <IconButton
          icon={Repeat}
          label={loop ? 'Loop: on' : 'Loop: off'}
          size="sm"
          active={loop}
          onClick={() => setLoop(!loop)}
        />
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          aria-label="Background volume"
          onChange={(e) => setVolume(Number(e.target.value))}
          className="ml-1 h-1 flex-1 cursor-pointer appearance-none rounded-full bg-white/10 accent-(--accent)"
        />
      </div>
    </div>
  );
}

/** A file's kind, on its thumbnail. */
const KIND_BADGE: Record<MediaKind, string> = {
  video: 'Video',
  audio: 'Audio',
  image: 'Picture',
};
