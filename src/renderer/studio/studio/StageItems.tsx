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
import { mediaUrl } from '../contract';
import { StreamVideo } from '../components/StreamVideo';
import { EffectCanvas } from '../effects/EffectCanvas';
import { useEffectProcessor } from '../effects/processor';
import { CameraProblemView } from '../components/CameraProblemView';
import { useCamera } from '../lib/cameraPool';
import { cn } from '../lib/cn';
import { useDismiss } from '../lib/useDismiss';
import { useMonitorSink } from '../lib/useMonitorSink';
import { logoBox } from '../overlay/logoPlacement';
import { itemAspect } from '../scenes/itemInfo';
import { stageContent } from '../scenes/liveView';
import {
  clampAspect,
  type CameraSceneItem,
  type MediaSceneItem,
  type SceneItem,
} from '../scenes/sceneItems';
import { useStudioStore } from '../state/studio';
import { useUiStore, type StageKey } from '../state/ui';
import { EXIT_MS, motionAnimation } from '../text/motion';
import { TextGraphic } from '../text/TextGraphic';
import { viewTransform } from '../follow/view';
import { useCameraViewsStore } from '../state/cameraViews';
import { VisualizerView } from '../visualizer/VisualizerView';
import { AnchorBadge, usePlacementDrag } from './usePlacementDrag';
import { NO_ITEMS } from '../scenes/sceneItems';
import { streamMediaProps } from '../lib/streamMix';
import { useStreamMix } from '../lib/useStreamMix';
import { ItemToolbar } from './ItemToolbar';
import { cued, groupOf, usePlaybackStore } from '../state/playback';
import { followPlayback, useFollowPlayback } from '../media/useFollowPlayback';
import { useReleaseMedia } from '../lib/useReleaseMedia';
import { useMediaLevel } from '../lib/useMediaLevel';
import { useVolume } from '../lib/useVolume';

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
      {shown.map((it) =>
        it.type === 'media' && it.kind === 'audio' ? (
          <SceneAudio key={it.id} item={it} audible={audible} stageKey={stageKey} />
        ) : (
          <StageItem
            key={it.id}
            item={it}
            sceneId={sceneId}
            stage={stage}
            stageKey={stageKey}
            editable={editable}
            audible={audible}
          />
        ),
      )}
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
      return <MediaView item={item} sceneId={sceneId} audible={audible} stageKey={stageKey} />;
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
          // Linear, a little longer than the ~125 ms between framings: one even glide. An ease-out
          // restarted 8×/s surged and settled each time (a visible pulse on the stream).
          transition: 'transform 160ms linear',
          willChange: view ? 'transform' : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Pictures and videos from the library, in their box. */
/**
 * A sound on the scene: nothing on the picture, just a player that follows the media bar,
 * heard on the monitoring device where the picture is audible and mixed into the stream (in the
 * stream window). It's chosen in Sources, not on the picture.
 */
function SceneAudio({
  item,
  audible,
  stageKey,
}: {
  item: MediaSceneItem;
  audible: boolean;
  stageKey: StageKey;
}) {
  const el = useRef<HTMLAudioElement>(null);
  useReleaseMedia(el);
  const group = groupOf(stageKey);
  const heard = usePlaybackStore((s) => audible || (group === 'edit' && cued(s, item.id)));
  useMonitorSink(el, heard);
  useStreamMix(el, undefined, heard);
  useVolume(el, useMediaLevel());
  const playback = usePlaybackStore((s) => s[group][item.id]);
  const setDuration = usePlaybackStore((s) => s.setDuration);
  useFollowPlayback(el, playback, item.loop);
  return (
    <audio
      ref={el}
      {...streamMediaProps}
      src={mediaUrl(item.mediaId)}
      autoPlay={!playback || playback.playing}
      loop={item.loop}
      muted={!heard || item.muted}
      onLoadedMetadata={(e) => {
        setDuration(group, item.id, e.currentTarget.duration);
        if (playback) followPlayback(e.currentTarget, playback, item.loop);
      }}
    />
  );
}

function MediaView({
  item,
  sceneId,
  audible,
  stageKey,
}: {
  item: MediaSceneItem;
  sceneId: string;
  audible: boolean;
  stageKey: StageKey;
}) {
  const video = useRef<HTMLVideoElement>(null);
  useReleaseMedia(video);
  const learnAspect = useLearnAspect(sceneId, item);
  // Where the media controls say it is (Live's is shared with the stream window).
  const group = groupOf(stageKey);
  const heard = usePlaybackStore((s) => audible || (group === 'edit' && cued(s, item.id)));
  useMonitorSink(video, heard);
  useStreamMix(video, undefined, heard);
  useVolume(video, useMediaLevel());
  const playback = usePlaybackStore((s) => s[group][item.id]);
  const setDuration = usePlaybackStore((s) => s.setDuration);
  useFollowPlayback(video, playback, item.loop);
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
      autoPlay={!playback || playback.playing}
      playsInline
      loop={item.loop}
      muted={!heard || item.muted}
      className="size-full object-contain"
      onLoadedMetadata={(e) => {
        learnAspect(e.currentTarget.videoHeight / e.currentTarget.videoWidth);
        setDuration(group, item.id, e.currentTarget.duration);
        if (playback) followPlayback(e.currentTarget, playback, item.loop);
      }}
    />
  );
}
