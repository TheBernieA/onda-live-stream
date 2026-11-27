import { type RefObject } from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Pencil,
  Radio,
  Settings2,
  TextCursorInput,
  Trash,
} from 'lucide-react';
import { MenuItem } from '../components/Popover';
import { useDismiss } from '../lib/useDismiss';
import { TOP_LAYER, useTopLayer } from '../lib/useTopLayer';
import { visibilityAction } from '../scenes/itemInfo';
import { livePut } from '../scenes/liveView';
import { type SceneItem } from '../scenes/sceneItems';
import { removeSceneItem } from '../state/deletions';
import { useStudioStore } from '../state/studio';
import { editStage, useUiStore } from '../state/ui';

/** ⋯ or right-click on a source: everything else it can do. */
export function RowMenu({
  item: it,
  sceneId,
  anchor,
  open,
  setOpen,
  onEdit,
  onRename,
}: {
  item: SceneItem;
  sceneId: string;
  /** The row: the menu opens under it, and clicks in it don't close the menu. */
  anchor: RefObject<HTMLLIElement | null>;
  open: boolean;
  setOpen: (open: boolean) => void;
  onEdit: () => void;
  onRename: () => void;
}) {
  const update = useStudioStore((s) => s.updateItem);
  const raise = useStudioStore((s) => s.raiseItem);
  const lower = useStudioStore((s) => s.lowerItem);
  const duplicate = useStudioStore((s) => s.duplicateItem);
  const putOnLive = useStudioStore((s) => s.putOnLive);
  const put = useStudioStore((s) => livePut(s, sceneId, it.id));
  const isFront = useStudioStore((s) => s.items[sceneId]?.at(-1)?.id === it.id);
  const isBack = useStudioStore((s) => s.items[sceneId]?.[0]?.id === it.id);
  const select = useUiStore((s) => s.select);
  const stage = editStage(useStudioStore((s) => s.studioMode));
  const close = (): void => setOpen(false);
  useDismiss(anchor, open, close);
  const panel = useTopLayer<HTMLDivElement>(anchor, open, { side: 'bottom', align: 'end' });
  const run = (f: () => void) => () => {
    close();
    f();
  };
  const show = visibilityAction(it);
  if (!open) return null;

  return (
    <div
      ref={panel}
      popover="manual"
      role="menu"
      className={`animate-pop ${TOP_LAYER} w-56 overflow-auto rounded-2xl border border-line-strong bg-overlay p-1.5 text-ink shadow-(--shadow-float)`}
    >
      <MenuItem
        icon={it.type === 'text' ? Pencil : Settings2}
        label={
          it.type === 'text'
            ? 'Edit text'
            : it.type === 'visualizer'
              ? 'Edit visualizer'
              : 'Edit on the picture'
        }
        onSelect={run(onEdit)}
      />
      <MenuItem icon={TextCursorInput} label="Rename" onSelect={run(onRename)} />
      <MenuItem
        icon={Copy}
        label="Duplicate"
        onSelect={run(() => {
          const copy = duplicate(sceneId, it.id);
          select({ sceneId, itemId: copy, stage });
        })}
      />
      {put && (
        <MenuItem
          icon={Radio}
          label={put === 'add' ? 'Put on Live' : 'Update on Live'}
          hint={put === 'add' ? 'Only this, without sending the scene' : 'Live shows an older copy'}
          onSelect={run(() => putOnLive(sceneId, it.id))}
        />
      )}
      <div className="mx-2 my-1 h-px bg-line" />
      <MenuItem
        icon={ArrowUpToLine}
        label="Bring to front"
        disabled={isFront}
        onSelect={run(() => raise(sceneId, it.id))}
      />
      <MenuItem
        icon={ArrowDownToLine}
        label="Send to back"
        disabled={isBack}
        onSelect={run(() => lower(sceneId, it.id))}
      />
      <MenuItem
        icon={it.locked ? LockOpen : Lock}
        label={it.locked ? 'Unlock' : 'Lock in place'}
        onSelect={run(() => update(sceneId, it.id, { locked: !it.locked }))}
      />
      <MenuItem
        icon={it.visible ? EyeOff : Eye}
        label={show.label}
        onSelect={run(() => update(sceneId, it.id, { visible: !it.visible }))}
      />
      <div className="mx-2 my-1 h-px bg-line" />
      <MenuItem
        icon={Trash}
        label="Remove"
        tone="danger"
        onSelect={run(() => void removeSceneItem(sceneId, it.id))}
      />
    </div>
  );
}
