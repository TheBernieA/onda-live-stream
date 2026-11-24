import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import {
  ArrowUpToLine,
  Check,
  FlipHorizontal2,
  Minus,
  Pencil,
  Plus,
  Repeat,
  Trash,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { mediaUrl } from '../contract';
import { StreamVideo } from '../components/StreamVideo';
import { EffectCanvas } from '../effects/EffectCanvas';
import { useEffectProcessor } from '../effects/processor';
import { CameraProblemView } from '../components/CameraProblemView';
import { useCamera } from '../lib/cameraPool';
import { cn } from '../lib/cn';
import { TOP_LAYER, useTopLayer } from '../lib/useTopLayer';
import { useMonitorSink } from '../lib/useMonitorSink';
import { ANCHORS, logoBox } from '../overlay/logoPlacement';
import { itemAspect, visibilityAction } from '../scenes/itemInfo';
import { stageContent } from '../scenes/liveView';
import {
  clampAspect,
  type CameraSceneItem,
  type MediaSceneItem,
  type Placement,
  type SceneItem,
} from '../scenes/sceneItems';
import { removeSceneItem } from '../state/deletions';
import { useStudioStore } from '../state/studio';
import { useUiStore, type StageKey } from '../state/ui';
import { TextGraphic } from '../text/TextGraphic';
import { AnchorBadge, usePlacementDrag } from './usePlacementDrag';
import { percent } from '../lib/format';
import { NO_ITEMS } from '../scenes/sceneItems';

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
  const boxRef = useRef<HTMLDivElement>(null);
  useDeselectOutside(selected, boxRef, select);
  /** While dragging or resizing: where it would be (saved on release). */
  const { live, onMove, onResize } = usePlacementDrag(
    item.placement,
    aspect,
    stage,
    (placement) => update(sceneId, item.id, { placement }),
    (e) => {
      e.stopPropagation();
      select({ sceneId, itemId: item.id, stage: stageKey });
    },
  );
  const placement = live ?? item.placement;
  const box = logoBox(placement, aspect);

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
      <ItemView item={item} sceneId={sceneId} audible={audible} stageKey={stageKey} />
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
          <AnchorBadge placement={live} />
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

/**
 * Pictures and cameras tell their real shape once loaded; the item takes it (within what a
 * saved item allows), and Live follows (scenes/liveView.ts › followFact).
 */
function useLearnAspect(sceneId: string, item: SceneItem): (aspect: number) => void {
  const update = useStudioStore((s) => s.updateItem);
  return (raw) => {
    if (!Number.isFinite(raw) || raw <= 0 || item.type === 'text') return;
    const a = clampAspect(raw);
    if (Math.abs(a - item.aspect) > 0.005) update(sceneId, item.id, { aspect: a });
  };
}

/** What an item shows, by kind. */
function ItemView({
  item,
  sceneId,
  audible,
  stageKey,
}: {
  item: SceneItem;
  sceneId: string;
  audible: boolean;
  stageKey: StageKey;
}) {
  switch (item.type) {
    case 'media':
      return <MediaView item={item} sceneId={sceneId} audible={audible} />;
    case 'camera':
      return <CameraView item={item} sceneId={sceneId} stageKey={stageKey} />;
    case 'text':
      return <TextGraphic item={item} />;
  }
}

/** A camera's live picture; if it can't open, why (in the box, so the creator sees it). */
function CameraView({
  item,
  sceneId,
  stageKey,
}: {
  item: CameraSceneItem;
  sceneId: string;
  stageKey: StageKey;
}) {
  const learnAspect = useLearnAspect(sceneId, item);
  const { stream, problem, retry } = useCamera(item.deviceId, item.quality);
  // Each stage draws its own effect: Live keeps its copy's until the next send.
  const processor = useEffectProcessor(stageKey, item.id, stream, item.effect);
  if (stream && processor) {
    return <EffectCanvas processor={processor} mirror={item.mirror} onAspect={learnAspect} />;
  }
  if (stream) {
    return <StreamVideo stream={stream} mirror={item.mirror} onAspect={learnAspect} />;
  }
  if (!problem) return <div className="size-full bg-black/40" />;
  return <CameraProblemView problem={problem} name={item.name} onRetry={retry} />;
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
  const video = useRef<HTMLVideoElement>(null);
  const learnAspect = useLearnAspect(sceneId, item);
  useMonitorSink(video, audible);
  const src = mediaUrl(item.mediaId);
  return item.kind === 'image' ? (
    <img
      src={src}
      alt=""
      draggable={false}
      className="size-full object-contain select-none"
      onLoad={(e) => learnAspect(e.currentTarget.naturalHeight / e.currentTarget.naturalWidth)}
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
      onLoadedMetadata={(e) =>
        learnAspect(e.currentTarget.videoHeight / e.currentTarget.videoWidth)
      }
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
        {percent(p.size)}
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
