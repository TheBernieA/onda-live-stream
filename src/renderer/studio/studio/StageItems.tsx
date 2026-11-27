import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  ArrowUpToLine,
  Check,
  FlipHorizontal2,
  Lock,
  LockOpen,
  Minus,
  Pencil,
  Plus,
  Repeat,
  ScanFace,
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
import { IconButton } from '../components/Button';
import { Divider } from '../components/Divider';
import { cn } from '../lib/cn';
import { useDismiss } from '../lib/useDismiss';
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
import { EXIT_MS, motionAnimation } from '../text/motion';
import { TextGraphic } from '../text/TextGraphic';
import { viewTransform } from '../follow/view';
import { SHOT_SIZES } from '../follow/framing';
import { useCameraViewsStore } from '../state/cameraViews';
import { VisualizerView } from '../visualizer/VisualizerView';
import { AnchorBadge, usePlacementDrag } from './usePlacementDrag';
import { percent } from '../lib/format';
import { NO_ITEMS } from '../scenes/sceneItems';
import { streamMediaProps } from '../lib/streamMix';
import { useStreamMix } from '../lib/useStreamMix';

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
  const shown = useMemo(() => items.filter((it) => it.visible), [items]);
  const leaving = useLeaving(shown);
  return (
    <>
      {shown.map((it) => (
        <StageItem
          key={it.id}
          item={it}
          sceneId={sceneId}
          stage={stage}
          stageKey={stageKey}
          editable={editable}
          audible={audible}
        />
      ))}
      {leaving.map((it) => (
        <StageItem
          key={`leaving:${it.id}`}
          item={it}
          sceneId={sceneId}
          stage={stage}
          stageKey={stageKey}
          editable={false}
          audible={false}
          leaving
        />
      ))}
    </>
  );
}

/**
 * Text that was just hidden or removed, kept on the picture while it plays its way out
 * (text/motion.ts). Anything else, or text set to cut, goes at once.
 */
function useLeaving(shown: SceneItem[]): SceneItem[] {
  const before = useRef(shown);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [leaving, setLeaving] = useState<SceneItem[]>([]);
  useEffect(() => {
    const now = new Set(shown.map((it) => it.id));
    const gone = before.current.filter(
      (it) => !now.has(it.id) && it.type === 'text' && it.motion !== 'none',
    );
    before.current = shown;
    // Back before it finished leaving: it enters again instead.
    const update = (list: SceneItem[]): SceneItem[] => {
      const kept = list.filter((it) => !now.has(it.id) && !gone.some((g) => g.id === it.id));
      return gone.length || kept.length !== list.length ? [...kept, ...gone] : list;
    };
    setLeaving(update);
    if (!gone.length) return;
    const t = setTimeout(() => {
      timers.current.delete(t);
      setLeaving((list) => list.filter((it) => !gone.includes(it)));
    }, EXIT_MS + 40);
    timers.current.add(t);
  }, [shown]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);
  return leaving;
}

function StageItem({
  item,
  sceneId,
  stage,
  stageKey,
  editable,
  audible,
  leaving = false,
}: {
  item: SceneItem;
  sceneId: string;
  stage: RefObject<HTMLDivElement | null>;
  stageKey: StageKey;
  editable: boolean;
  audible: boolean;
  /** Playing its way out (useLeaving). */
  leaving?: boolean;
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
  // Let go on a click elsewhere in the preview, or Escape (panels and fields keep it).
  const deselect = useCallback(() => select(null), [select]);
  useDismiss(boxRef, selected, deselect, { within: '[data-preview-area]', keepWhileTyping: true });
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
  // Locked: a click selects it (for its toolbar), but it never moves or resizes.
  const locked = item.locked === true;
  const grabLocked = (e: ReactPointerEvent<HTMLElement>): void => {
    e.stopPropagation();
    select({ sceneId, itemId: item.id, stage: stageKey });
  };
  const placement = live ?? item.placement;
  const box = logoBox(placement, aspect);

  return (
    <div
      ref={boxRef}
      className={cn('absolute', editable && (locked ? 'cursor-default' : 'cursor-move touch-none'))}
      style={{
        left: `${box.x * 100}%`,
        top: `${box.y * 100}%`,
        width: `${box.w * 100}%`,
        height: `${box.h * 100}%`,
      }}
      onPointerDown={!editable ? undefined : locked ? grabLocked : onMove}
    >
      {item.type === 'text' ? (
        <div
          className={cn('size-full', leaving && 'pointer-events-none')}
          style={{ animation: motionAnimation(item.motion, leaving ? 'out' : 'in') }}
        >
          <TextGraphic item={item} />
        </div>
      ) : (
        <ItemView item={item} sceneId={sceneId} audible={audible} stageKey={stageKey} />
      )}
      {editable && (
        <span
          className={cn(
            'pointer-events-none absolute -inset-px rounded-[3px] border transition',
            selected ? 'border-accent' : 'border-transparent hover:border-white/40',
          )}
        />
      )}
      {editable && selected && !locked && (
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
 * Pictures and cameras tell their real shape once loaded; the item takes it (within what a
 * saved item allows), and Live follows (scenes/liveView.ts › followFact).
 */
function useLearnAspect(
  sceneId: string,
  item: MediaSceneItem | CameraSceneItem,
): (aspect: number) => void {
  const update = useStudioStore((s) => s.updateItem);
  return (raw) => {
    if (!Number.isFinite(raw) || raw <= 0) return;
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
    case 'visualizer':
      return <VisualizerView item={item} />;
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
    return (
      <FollowFrame deviceId={item.deviceId} mirror={item.mirror}>
        <EffectCanvas processor={processor} mirror={item.mirror} onAspect={learnAspect} />
      </FollowFrame>
    );
  }
  if (stream) {
    return (
      <FollowFrame deviceId={item.deviceId} mirror={item.mirror}>
        <StreamVideo stream={stream} mirror={item.mirror} onAspect={learnAspect} />
      </FollowFrame>
    );
  }
  if (!problem) return <div className="size-full bg-black/40" />;
  return <CameraProblemView problem={problem} name={item.name} onRetry={retry} />;
}

/**
 * Follow me's framing of a camera: the picture moved and zoomed inside its box (which clips it),
 * a CSS transform the GPU applies as it composites. It glides between framings (they arrive
 * about 8 times a second), and back to the whole picture when Follow me stops.
 */
function FollowFrame({
  deviceId,
  mirror,
  children,
}: {
  deviceId: string;
  mirror: boolean;
  children: ReactNode;
}) {
  const view = useCameraViewsStore((s) => s.views[deviceId]);
  const transform = viewTransform(view, mirror);
  return (
    <div className="size-full overflow-hidden">
      <div
        className="size-full"
        style={{
          transform,
          transition: 'transform 240ms ease-out',
          willChange: view ? 'transform' : undefined,
        }}
      >
        {children}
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
  const video = useRef<HTMLVideoElement>(null);
  const learnAspect = useLearnAspect(sceneId, item);
  useMonitorSink(video, audible);
  useStreamMix(video);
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
      {...streamMediaProps}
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
      className={`${TOP_LAYER} flex cursor-default items-center gap-0.5 overflow-visible rounded-lg border border-line-strong bg-overlay p-0.5 text-ink shadow-(--shadow-float)`}
    >
      {/* Locked: nothing here moves or resizes it. */}
      {!item.locked && (
        <>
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
                  className={cn(
                    'size-1 rounded-[1px]',
                    p.anchor === a ? 'bg-accent' : 'bg-white/30',
                  )}
                />
              </button>
            ))}
          </div>
          <Divider className="mx-0.5" />
          <IconButton
            size="sm"
            icon={Minus}
            label="Smaller"
            onClick={() => place({ size: Math.max(0.05, Math.round((p.size - 0.05) * 100) / 100) })}
          />
          <span className="w-9 text-center font-mono text-[10.5px] text-ink-2 tabular-nums">
            {percent(p.size)}
          </span>
          <IconButton
            size="sm"
            icon={Plus}
            label="Bigger"
            onClick={() => place({ size: Math.min(1, Math.round((p.size + 0.05) * 100) / 100) })}
          />
          <Divider className="mx-0.5" />
        </>
      )}
      {item.type === 'media' && item.kind === 'video' && (
        <>
          <IconButton
            size="sm"
            icon={item.muted ? VolumeX : Volume2}
            label={item.muted ? 'Unmute' : 'Mute'}
            onClick={() => update(sceneId, item.id, { muted: !item.muted })}
          />
          <IconButton
            size="sm"
            icon={Repeat}
            label={item.loop ? 'Play once' : 'Loop'}
            active={item.loop}
            onClick={() => update(sceneId, item.id, { loop: !item.loop })}
          />
          <Divider className="mx-0.5" />
        </>
      )}
      {item.type === 'camera' && (
        <>
          <FollowControls item={item} sceneId={sceneId} />
          <IconButton
            size="sm"
            icon={FlipHorizontal2}
            label={item.mirror ? 'Don’t mirror' : 'Mirror'}
            active={item.mirror}
            onClick={() => update(sceneId, item.id, { mirror: !item.mirror })}
          />
          <Divider className="mx-0.5" />
        </>
      )}
      {item.type === 'text' && (
        <IconButton size="sm" icon={Pencil} label="Edit text" onClick={() => openDrawer('text')} />
      )}
      {item.type === 'visualizer' && (
        <IconButton
          size="sm"
          icon={Pencil}
          label="Edit visualizer"
          onClick={() => openDrawer('visualizer')}
        />
      )}
      <IconButton size="sm" icon={Check} label="Done (Esc)" onClick={() => select(null)} />
      <Divider className="mx-0.5" />
      <IconButton
        size="sm"
        icon={item.locked ? Lock : LockOpen}
        label={item.locked ? 'Unlock' : 'Lock in place'}
        active={item.locked}
        onClick={() => update(sceneId, item.id, { locked: !item.locked })}
      />
      <IconButton
        size="sm"
        icon={ArrowUpToLine}
        label="Bring to front"
        onClick={() => raise(sceneId, item.id)}
      />
      <IconButton
        size="sm"
        icon={hide.icon}
        label={hide.label}
        onClick={() => update(sceneId, item.id, { visible: false })}
      />
      <IconButton
        size="sm"
        icon={Trash}
        label="Remove"
        tone="danger"
        onClick={() => void removeSceneItem(sceneId, item.id)}
      />
    </div>
  );
}

const SIZE_LABEL = { close: 'Close', waist: 'Waist', full: 'Full' } as const;
const SIZE_HINT = {
  close: 'Close-up: head and shoulders',
  waist: 'Waist up: you and your hands',
  full: 'Head to feet, with room to move',
} as const;

/**
 * Follow me on a camera item's toolbar: on or off, and how close (a click steps through Close,
 * Waist and Full). The framing is decided in the studio (follow/runner.ts).
 */
function FollowControls({ item, sceneId }: { item: CameraSceneItem; sceneId: string }) {
  const update = useStudioStore((s) => s.updateItem);
  const follow = item.follow ?? { on: false, size: 'waist' as const };
  const status = useCameraViewsStore((s) => s.status[item.deviceId]);
  const next = SHOT_SIZES[(SHOT_SIZES.indexOf(follow.size) + 1) % SHOT_SIZES.length] ?? 'waist';
  return (
    <>
      <IconButton
        size="sm"
        icon={ScanFace}
        label={
          follow.on
            ? status === 'failed'
              ? 'Follow me couldn’t start (the camera or its model): click to stop, then try again'
              : status === 'lost'
                ? 'Follow me: looking for you (click to stop)'
                : 'Stop following'
            : 'Follow me: keep you framed as you move'
        }
        active={follow.on}
        onClick={() => update(sceneId, item.id, { follow: { ...follow, on: !follow.on } })}
      />
      {follow.on && (
        <button
          type="button"
          data-tip={`${SIZE_HINT[follow.size]}. Click for ${SIZE_LABEL[next]}`}
          onClick={() => update(sceneId, item.id, { follow: { ...follow, size: next } })}
          className="h-6 w-11 rounded-md text-center text-[11px] font-medium text-ink-2 hover:bg-white/10 hover:text-ink"
        >
          {SIZE_LABEL[follow.size]}
        </button>
      )}
      <Divider className="mx-0.5" />
    </>
  );
}
