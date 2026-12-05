import type { PointerEvent as ReactPointerEvent, ReactNode, RefObject } from 'react';
import { SceneBackdrop } from '../backgrounds/SceneBackdrop';
import { CoverLayer } from '../cover/CoverLayer';
import { cn } from '../lib/cn';
import { logoBox, type LogoPlacement } from '../overlay/logoPlacement';
import { useCoverStore } from '../state/cover';
import { useStudioStore } from '../state/studio';
import { stageContent } from '../scenes/liveView';
import type { StageKey } from '../state/ui';
import { StageItems } from './StageItems';
import { AnchorBadge } from './usePlacementDrag';

/**
 * One picture as it's composed: the scene's background, its items, the cover (on Live) and the
 * logo, filling its box. The studio's stages and the stream window draw with this same
 * component, so what Live shows is what goes out.
 */
export function Picture({
  sceneId,
  stageKey,
  stage,
  editable = false,
  audible = false,
  fadeMs = 0,
  under,
  over,
  logoDrag,
}: {
  sceneId: string;
  stageKey: StageKey;
  /** The box the picture fills (items are placed and dragged against it). */
  stage: RefObject<HTMLDivElement | null>;
  editable?: boolean;
  /** Its videos play their sound (Live; the stream). */
  audible?: boolean;
  /** A scene coming in fades over this long (Live's transition). */
  fadeMs?: number;
  /** Drawn over the background, under the items (the empty-scene placeholder). */
  under?: ReactNode;
  /** Drawn over everything but the logo (guides). */
  over?: ReactNode;
  /** The studio's logo dragging; the stream window has none. */
  logoDrag?: {
    live: LogoPlacement | null;
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  };
}) {
  // A covered Live is silent too (its videos), not just hidden.
  const covered = useCoverStore((s) => s.on);
  const isLive = stageKey !== 'edit';
  // What the backdrop shows: re-sending the same scene and background keeps it as it is (a video
  // background carries on instead of restarting from its first frame with a black flash).
  const look = useStudioStore((s) => {
    const bg = stageContent(s, sceneId, stageKey === 'live').background;
    return !bg || bg.kind === 'none' ? 'none' : bg.kind === 'preset' ? bg.id : bg.mediaId;
  });
  return (
    <>
      {/* Keyed by scene and background: a new one on Live fades in over the transition. */}
      <div
        key={`${sceneId}:${look}`}
        className="absolute inset-0"
        style={fadeMs ? { animation: `stage-in ${fadeMs}ms ease-out both` } : undefined}
      >
        <SceneBackdrop sceneId={sceneId} live={stageKey === 'live'} />
        {under}
      </div>
      <StageItems
        sceneId={sceneId}
        stage={stage}
        stageKey={stageKey}
        editable={editable}
        audible={audible && !(covered && isLive)}
      />
      {/* The cover hides what Live shows (the scene, not the logo) while it's on. */}
      {isLive && <CoverLayer />}
      {over}
      <Logo editable={editable} drag={logoDrag} />
    </>
  );
}

function Logo({
  editable,
  drag,
}: {
  editable: boolean;
  drag?: { live: LogoPlacement | null; onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void };
}) {
  const logo = useStudioStore((s) => s.logo);
  if (!logo.src || !logo.visible) return null;
  const moving = drag?.live ?? null;
  const box = logoBox(moving ?? logo, logo.aspect);
  return (
    <div
      role="img"
      aria-label={editable ? 'Logo: drag to move' : 'Logo'}
      onPointerDown={editable ? drag?.onPointerDown : undefined}
      className={cn(
        'group absolute touch-none',
        editable && 'cursor-move',
        moving && 'outline-2 outline-offset-2',
        moving && (moving.anchor ? 'outline-accent' : 'outline-white/60'),
      )}
      style={{
        left: `${box.x * 100}%`,
        top: `${box.y * 100}%`,
        width: `${box.w * 100}%`,
        height: `${box.h * 100}%`,
        opacity: logo.opacity,
      }}
    >
      <img src={logo.src} alt="" draggable={false} className="size-full object-contain" />
      {editable && (
        <span className="pointer-events-none absolute -inset-1 rounded-md border border-white/0 transition group-hover:border-white/50" />
      )}
      <AnchorBadge placement={moving} />
    </div>
  );
}
