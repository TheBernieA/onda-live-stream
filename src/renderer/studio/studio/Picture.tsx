import type { PointerEvent as ReactPointerEvent, ReactNode, RefObject } from 'react';
import { SceneBackdrop } from '../backgrounds/SceneBackdrop';
import { CoverLayer } from '../cover/CoverLayer';
import { cn } from '../lib/cn';
import { logoBox, type LogoPlacement } from '../overlay/logoPlacement';
import { useCoverStore } from '../state/cover';
import { useStudioStore } from '../state/studio';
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
  take = 0,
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
  /** Counts sends to Live, so a re-sent scene fades in again. */
  take?: number;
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
  return (
    <>
      {/* Keyed by scene: a new scene on Live fades in over the transition's length. */}
      <div
        key={`${sceneId}:${take}`}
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
