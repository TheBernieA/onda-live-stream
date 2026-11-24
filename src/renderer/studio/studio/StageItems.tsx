import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  ArrowUpToLine,
  Check,
  CameraOff,
  FlipHorizontal2,
  Minus,
  Pencil,
  Plus,
  Repeat,
  Trash,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { mediaUrl } from '../../../electron/mediaTypes';
import { StreamVideo } from '../components/StreamVideo';
import { EffectCanvas } from '../effects/EffectCanvas';
import { useEffectProcessor } from '../effects/processor';
import { describeCameraProblem, useCamera } from '../lib/cameraPool';
import { cn } from '../lib/cn';
import { TOP_LAYER, useTopLayer } from '../lib/useTopLayer';
import { useDrag } from '../lib/useDrag';
import { ANCHORS, dropLogo, logoBox } from '../overlay/logoPlacement';
import { itemAspect, visibilityAction } from '../scenes/itemInfo';
import { stageContent } from '../scenes/liveView';
import type { CameraSceneItem, MediaSceneItem, Placement, SceneItem } from '../scenes/sceneItems';
import { removeSceneItem } from '../state/deletions';
import { usePrefsStore } from '../state/prefs';
import { useStudioStore } from '../state/studio';
import { useUiStore, type StageKey } from '../state/ui';
import { TextGraphic } from '../text/TextGraphic';

const NO_ITEMS: SceneItem[] = [];

/**
 * A scene's items on a stage, back to front. On an editable stage they can be selected, dragged
 * (snapping to the nine spots), resized from the corner, and changed from their toolbar.
 */
export function StageItems({
  sceneId,
  stage,
  stageKey,
  editable,
  audible,
}: {
  sceneId: string;
  stage: RefObject<HTMLDivElement | null>;
  stageKey: StageKey;
  editable: boolean;
  /** Videos play their sound here (the Live stage; Edit stays quiet). */
  audible: boolean;
}) {
  const items = useStudioStore(
    (s) => stageContent(s, sceneId, stageKey === 'live').items ?? NO_ITEMS,
  );
  return (
    <>
      {items.map((it) =>
        it.visible ? (
          <StageItem
            key={it.id}
            item={it}
            sceneId={sceneId}
            stage={stage}
            stageKey={stageKey}
            editable={editable}
            audible={audible}
          />
        ) : null,
      )}
    </>
  );
}

function StageItem({
  item,
  sceneId,
  stage,
  stageKey,
  editable,
  audible,
}: {
  item: SceneItem;
  sceneId: string;
  stage: RefObject<HTMLDivElement | null>;
  stageKey: StageKey;
  editable: boolean;
  audible: boolean;
}) {
  const update = useStudioStore((s) => s.updateItem);
  const selected = useUiStore(
    (s) =>
      s.selected?.sceneId === sceneId &&
      s.selected.itemId === item.id &&
      s.selected.stage === stageKey,
  );
  const select = useUiStore((s) => s.select);
  const aspect = itemAspect(item);
  /** While dragging or resizing: where it would be (saved on release). */
  const [live, setLive] = useState<Placement | null>(null);
  const pending = useRef<Placement | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useDeselectOutside(selected, boxRef, select);
  const start = useRef<{ x: number; y: number; size: number }>({ x: 0, y: 0, size: 0 });
  const placement = live ?? item.placement;
  const box = logoBox(placement, aspect);

  const stageSize = (): { w: number; h: number } => {
    const r = stage.current?.getBoundingClientRect();
    return { w: r?.width ?? 1, h: r?.height ?? 1 };
  };
  const commit = (): void => {
    if (pending.current) update(sceneId, item.id, { placement: pending.current });
    pending.current = null;
    setLive(null);
  };
  const preview = (p: Placement): void => {
    pending.current = p;
    setLive(p);
  };

  const onMove = useDrag(
    (dx, dy) => {
      const { w, h } = stageSize();
      preview(dropLogo(item.placement, aspect, start.current.x + dx / w, start.current.y + dy / h));
    },
    (e) => {
      e.stopPropagation();
      select({ sceneId, itemId: item.id, stage: stageKey });
      const b = logoBox(item.placement, aspect);
      start.current = { x: b.x, y: b.y, size: item.placement.size };
    },
    commit,
  );
  const onResize = useDrag(
    (dx) => {
      const { w } = stageSize();
      const size = Math.min(1, Math.max(0.05, start.current.size + dx / w));
      // Pinned items stay pinned (their corner holds); free ones keep their top-left.
      preview(
        item.placement.anchor
          ? { ...item.placement, size }
          : { ...item.placement, anchor: null, x: start.current.x, y: start.current.y, size },
      );
    },
    (e) => {
      e.stopPropagation();
      const b = logoBox(item.placement, aspect);
      start.current = { x: b.x, y: b.y, size: item.placement.size };
    },
    commit,
  );

  return (
    <div
      ref={boxRef}
      className={cn('absolute', editable && 'cursor-move touch-none')}
      style={{
        left: `${box.x * 100}%`,
        top: `${box.y * 100}%`,
        width: `${box.w * 100}%`,
        height: `${box.h * 100}%`,
      }}
      onPointerDown={editable ? onMove : undefined}
    >
      <ItemView item={item} sceneId={sceneId} audible={audible} />
      {editable && (
        <span
          className={cn(
            'pointer-events-none absolute -inset-px rounded-[3px] border transition',
            selected
              ? 'border-accent shadow-[0_0_0_1px_var(--accent)]'
              : 'border-transparent hover:border-white/40',
          )}
        />
      )}
      {editable && selected && (
        <>
          <span
            onPointerDown={onResize}
            role="slider"
            aria-label="Resize"
            aria-valuenow={Math.round(placement.size * 100)}
            className="absolute -right-1.5 -bottom-1.5 size-3 cursor-nwse-resize rounded-[3px] border-2 border-white bg-accent shadow"
          />
          {live?.anchor && (
            <span className="accent-gradient pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white">
              {live.anchor.replace('-', ' ')}
            </span>
          )}
        </>
      )}
      {editable && selected && !live && (
        <ItemToolbar item={item} sceneId={sceneId} anchor={stage} />
      )}
    </div>
  );
}

/**
 * A selected item lets go when the creator clicks elsewhere in the preview (the other stage,
 * the space around the picture, its header) or presses Escape. Clicks in panels and popups keep
 * it, so its text can be edited in the Text panel. An item filling the whole picture can always
 * be let go this way.
 */
function useDeselectOutside(
  selected: boolean,
  box: RefObject<HTMLElement | null>,
  select: (s: null) => void,
): void {
  useEffect(() => {
    if (!selected) return;
    const onPointer = (e: PointerEvent): void => {
      const t = e.target as Element | null;
      if (t?.closest('[data-preview-area]') && !box.current?.contains(t)) select(null);
    };
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (e.key !== 'Escape' || t?.closest('dialog, input, textarea, select')) return;
      select(null);
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [selected, box, select]);
}

/** What an item shows, by kind. */
function ItemView({
  item,
  sceneId,
  audible,
}: {
  item: SceneItem;
  sceneId: string;
  audible: boolean;
}) {
  switch (item.type) {
    case 'media':
      return <MediaView item={item} sceneId={sceneId} audible={audible} />;
    case 'camera':
      return <CameraView item={item} sceneId={sceneId} />;
    case 'text':
      return <TextGraphic item={item} />;
  }
}

/** A camera's live picture; if it can't open, why (in the box, so the creator sees it). */
function CameraView({ item, sceneId }: { item: CameraSceneItem; sceneId: string }) {
  const update = useStudioStore((s) => s.updateItem);
  const { stream, problem } = useCamera(item.deviceId, item.quality);
  const processor = useEffectProcessor(item.id, stream, item.effect);
  if (stream && processor) return <EffectCanvas processor={processor} mirror={item.mirror} />;
  if (stream) {
    return (
      <StreamVideo
        stream={stream}
        mirror={item.mirror}
        onAspect={(a) => {
          if (Math.abs(a - item.aspect) > 0.005) update(sceneId, item.id, { aspect: a });
        }}
      />
    );
  }
  if (!problem) return <div className="size-full bg-black/40" />;
  const { title } = describeCameraProblem(problem);
  return (
    // Sized against its own box, so the message fits a corner camera and a full-frame one alike.
    <div className="size-full [container-type:size]">
      <div className="flex size-full flex-col items-center justify-center gap-[2cqh] bg-black/70 p-[4cqw] text-center">
        <CameraOff className="size-[clamp(10px,12cqh,28px)] text-ink-3" />
        <span className="text-[clamp(8px,9cqh,15px)] font-medium text-ink-2">{title}</span>
        <span className="max-w-full truncate text-[clamp(7px,7cqh,12px)] text-ink-3">
          {item.name}
        </span>
      </div>
    </div>
  );
}

/** Pictures and videos from the library, in their box. */
function MediaView({
  item,
  sceneId,
  audible,
}: {
  item: MediaSceneItem;
  sceneId: string;
  audible: boolean;
}) {
  const update = useStudioStore((s) => s.updateItem);
  const monitor = usePrefsStore((s) => s.monitorDeviceId);
  const video = useRef<HTMLVideoElement>(null);
  const learnAspect = (w: number, h: number): void => {
    const a = w > 0 ? h / w : 0;
    if (a > 0 && Math.abs(a - item.aspect) > 0.005) update(sceneId, item.id, { aspect: a });
  };
  useEffect(() => {
    const v = video.current;
    if (v && audible && monitor !== 'default') void v.setSinkId(monitor).catch(() => undefined);
  }, [audible, monitor]);
  const src = mediaUrl(item.mediaId);
  return item.kind === 'image' ? (
    <img
      src={src}
      alt=""
      draggable={false}
      className="size-full object-contain select-none"
      onLoad={(e) => learnAspect(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
    />
  ) : (
    <video
      ref={video}
      src={src}
      autoPlay
      playsInline
      loop={item.loop}
      muted={!audible || item.muted}
      className="size-full object-contain"
      onLoadedMetadata={(e) => learnAspect(e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
    />
  );
}

/**
 * The selected item's controls, in one place under the picture (above it when there's no room)
 * so they stay put while the item moves or resizes. In the top layer, so nothing clips them.
 */
function ItemToolbar({
  item,
  sceneId,
  anchor,
}: {
  item: SceneItem;
  sceneId: string;
  /** The stage: the toolbar sits against the picture, not the item. */
  anchor: RefObject<HTMLDivElement | null>;
}) {
  const bar = useTopLayer<HTMLDivElement>(anchor, true, { side: 'bottom', align: 'start' });
  const hide = visibilityAction(item);
  const update = useStudioStore((s) => s.updateItem);
  const raise = useStudioStore((s) => s.raiseItem);
  const openDrawer = useUiStore((s) => s.openDrawer);
  const select = useUiStore((s) => s.select);
  const p = item.placement;
  const place = (patch: Partial<Placement>): void =>
    update(sceneId, item.id, { placement: { ...p, ...patch } });
  return (
    <div
      ref={bar}
      popover="manual"
      onPointerDown={(e) => e.stopPropagation()}
      className={`${TOP_LAYER} flex cursor-default items-center gap-0.5 overflow-visible rounded-lg border border-line-strong bg-[#15161c]/95 p-0.5 text-ink shadow-(--shadow-float) backdrop-blur`}
    >
      <div
        className="grid grid-cols-3 gap-px rounded-md p-0.5"
        role="radiogroup"
        aria-label="Position"
      >
        {ANCHORS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={p.anchor === a}
            aria-label={a.replace('-', ' ')}
            data-tip={a.replace('-', ' ')}
            onClick={() => place({ anchor: a })}
            className="grid size-3 place-items-center rounded-[3px] hover:bg-white/10"
          >
            <span
              className={cn('size-1 rounded-[1px]', p.anchor === a ? 'bg-accent' : 'bg-white/30')}
            />
          </button>
        ))}
      </div>
      <Sep />
      <Tool
        label="Smaller"
        onClick={() => place({ size: Math.max(0.05, Math.round((p.size - 0.05) * 100) / 100) })}
      >
        <Minus size={13} />
      </Tool>
      <span className="w-9 text-center font-mono text-[10.5px] text-ink-2 tabular-nums">
        {Math.round(p.size * 100)}%
      </span>
      <Tool
        label="Bigger"
        onClick={() => place({ size: Math.min(1, Math.round((p.size + 0.05) * 100) / 100) })}
      >
        <Plus size={13} />
      </Tool>
      <Sep />
      {item.type === 'media' && item.kind === 'video' && (
        <>
          <Tool
            label={item.muted ? 'Unmute' : 'Mute'}
            onClick={() => update(sceneId, item.id, { muted: !item.muted })}
          >
            {item.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </Tool>
          <Tool
            label={item.loop ? 'Play once' : 'Loop'}
            on={item.loop}
            onClick={() => update(sceneId, item.id, { loop: !item.loop })}
          >
            <Repeat size={13} />
          </Tool>
          <Sep />
        </>
      )}
      {item.type === 'camera' && (
        <>
          <Tool
            label={item.mirror ? 'Don’t mirror' : 'Mirror'}
            on={item.mirror}
            onClick={() => update(sceneId, item.id, { mirror: !item.mirror })}
          >
            <FlipHorizontal2 size={13} />
          </Tool>
          <Sep />
        </>
      )}
      {item.type === 'text' && (
        <Tool label="Edit text" onClick={() => openDrawer('text')}>
          <Pencil size={13} />
        </Tool>
      )}
      <Tool label="Done (Esc)" onClick={() => select(null)}>
        <Check size={13} />
      </Tool>
      <Sep />
      <Tool label="Bring to front" onClick={() => raise(sceneId, item.id)}>
        <ArrowUpToLine size={13} />
      </Tool>
      <Tool label={hide.label} onClick={() => update(sceneId, item.id, { visible: false })}>
        <hide.icon size={13} />
      </Tool>
      <Tool label="Remove" danger onClick={() => void removeSceneItem(sceneId, item.id)}>
        <Trash size={13} />
      </Tool>
    </div>
  );
}

function Tool({
  label,
  onClick,
  on,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  on?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      onClick={onClick}
      className={cn(
        'grid size-6 place-items-center rounded-md transition',
        on
          ? 'bg-accent/20 text-accent'
          : danger
            ? 'text-ink-2 hover:bg-live/15 hover:text-live'
            : 'text-ink-2 hover:bg-white/10 hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-0.5 h-4 w-px bg-line-strong" />;
