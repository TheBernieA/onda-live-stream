import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import {
  Eye,
  FileAudio,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Square,
  Trash,
  Upload,
} from 'lucide-react';
import { mediaUrl, type MediaItem, type MediaKind } from '../../../electron/mediaTypes';
import { Badge } from '../components/Badge';
import { IconButton } from '../components/Button';
import { Segmented } from '../components/Segmented';
import { cn } from '../lib/cn';
import { freeCorner, type MediaSceneItem, type SceneItem } from '../scenes/sceneItems';
import { useMediaStore } from '../state/media';
import { usePlayerStore } from '../state/player';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { DrawerFrame } from './Drawer';

type Filter = 'all' | MediaKind;

const formatSize = (b: number): string =>
  b >= 1e9
    ? `${(b / 1e9).toFixed(1)} GB`
    : b >= 1e6
      ? `${(b / 1e6).toFixed(1)} MB`
      : `${Math.max(1, Math.round(b / 1e3))} KB`;

/** Media: the creator's videos, sounds and pictures, ready to preview or send live. */
export function MediaPanel() {
  const items = useMediaStore((s) => s.items);
  const load = useMediaStore((s) => s.load);
  const pick = useMediaStore((s) => s.pick);
  const addFiles = useMediaStore((s) => s.addFiles);
  const [filter, setFilter] = useState<Filter>('all');
  const [over, setOver] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);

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
        <p className="mt-auto flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-3">
          <Badge>Soon</Badge> Media sound and pictures reach the stream when the compositor and
          sound engine land.
        </p>
      </div>
    </DrawerFrame>
  );
}

function MediaCard({ m }: { m: MediaItem }) {
  const remove = useMediaStore((s) => s.remove);
  const studioMode = useStudioStore((s) => s.studioMode);
  const addItem = useStudioStore((s) => s.addItem);
  const select = useUiStore((s) => s.select);
  const play = usePlayerStore((s) => s.play);
  const playing = usePlayerStore((s) => s.mediaId === m.id && s.playing);
  const src = mediaUrl(m.id);

  const itemsIn = (to: 'edit' | 'live'): SceneItem[] => {
    const s = useStudioStore.getState();
    return s.items[to === 'edit' && s.studioMode ? s.previewSceneId : s.activeSceneId] ?? [];
  };
  const place = (to: 'edit' | 'live'): void => {
    if (m.kind === 'audio') return;
    const item: MediaSceneItem = {
      id: crypto.randomUUID(),
      type: 'media',
      mediaId: m.id,
      kind: m.kind,
      name: m.name,
      aspect: m.kind === 'video' ? 9 / 16 : 0.75,
      loop: true,
      muted: false,
      visible: true,
      placement: { anchor: freeCorner(itemsIn(to)), x: 0, y: 0, size: 0.32, margin: 0.025 },
    };
    const sceneId = addItem(to, item);
    select({ sceneId, itemId: item.id, stage: !studioMode ? 'single' : to });
  };

  return (
    <li className="group surface-raised overflow-hidden rounded-xl">
      <div className="relative aspect-video bg-black/40">
        {m.kind === 'image' && (
          <img src={src} alt="" className="size-full object-cover" draggable={false} />
        )}
        {m.kind === 'video' && (
          <video src={`${src}#t=1`} preload="metadata" muted className="size-full object-cover" />
        )}
        {m.kind === 'audio' && (
          <div className="grid size-full place-items-center bg-linear-to-br from-accent/25 to-transparent">
            <FileAudio size={22} className="text-ink-2" />
          </div>
        )}
        <span className="absolute top-1 left-1 rounded-[5px] bg-black/60 px-1 py-px text-[9.5px] font-semibold tracking-wide text-ink-2 uppercase backdrop-blur">
          {m.kind === 'image' ? 'picture' : m.kind}
        </span>
        <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/55 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
          {m.kind === 'audio' ? (
            <CardButton
              label={playing ? 'Pause' : 'Play in the background'}
              onClick={() => play(m.id)}
              primary
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </CardButton>
          ) : (
            <>
              {studioMode && (
                <CardButton label="Preview in Edit" onClick={() => place('edit')}>
                  <Eye size={14} />
                </CardButton>
              )}
              <CardButton label="Send live" onClick={() => place('live')} primary>
                <Radio size={14} />
              </CardButton>
            </>
          )}
        </div>
        <button
          type="button"
          aria-label={`Remove ${m.name}`}
          data-tip="Remove from media"
          onClick={() => void remove(m.id)}
          className="absolute top-1 right-1 grid size-6 place-items-center rounded-md bg-black/60 text-ink-2 opacity-0 backdrop-blur transition group-hover:opacity-100 hover:text-live"
        >
          <Trash size={12} />
        </button>
        {playing && (
          <span className="absolute right-1 bottom-1 size-2 rounded-full bg-ok shadow-[0_0_8px_var(--color-ok)]" />
        )}
      </div>
      <div className="px-2 py-1.5">
        <div className="truncate text-[11.5px] font-medium" title={m.name}>
          {m.name}
        </div>
        <div className="text-[10.5px] text-ink-3">{formatSize(m.size)}</div>
      </div>
    </li>
  );
}

function CardButton({
  label,
  onClick,
  primary,
  children,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      onClick={onClick}
      className={cn(
        'grid size-8 place-items-center rounded-lg shadow transition',
        primary
          ? 'bg-live text-white hover:brightness-110'
          : 'bg-white/90 text-black hover:bg-white',
      )}
    >
      {children}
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
