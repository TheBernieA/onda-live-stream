import { AnchorGrid } from '../components/AnchorGrid';
import { type RefObject } from 'react';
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
import { IconButton } from '../components/Button';
import { Divider } from '../components/Divider';
import { TOP_LAYER, useTopLayer } from '../lib/useTopLayer';
import { visibilityAction } from '../scenes/itemInfo';
import { type CameraSceneItem, type Placement, type SceneItem } from '../scenes/sceneItems';
import { removeSceneItem } from '../state/deletions';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { SHOT_SIZES } from '../follow/framing';
import { useCameraViewsStore } from '../state/cameraViews';
import { percent } from '../lib/format';

/**
 * The selected item's controls, in one place under the picture (above it when there's no room)
 * so they stay put while the item moves or resizes. In the top layer, so nothing clips them.
 */
export function ItemToolbar({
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
          <AnchorGrid label="Position" value={p.anchor} onChange={(anchor) => place({ anchor })} />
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
