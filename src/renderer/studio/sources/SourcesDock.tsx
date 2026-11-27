import {
  createElement,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Copy,
  Eye,
  EyeOff,
  Image,
  Lock,
  LockOpen,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  Radio,
  Settings2,
  TextCursorInput,
  Trash,
  Type,
  Webcam,
} from 'lucide-react';
import { IconButton } from '../components/Button';
import { Divider } from '../components/Divider';
import { MenuItem } from '../components/Popover';
import { cn } from '../lib/cn';
import { useDismiss } from '../lib/useDismiss';
import { TOP_LAYER, useTopLayer } from '../lib/useTopLayer';
import {
  defaultLabel,
  itemDetail,
  itemIcon,
  itemLabel,
  visibilityAction,
} from '../scenes/itemInfo';
import { isOnAir, livePut } from '../scenes/liveView';
import { NO_ITEMS, type SceneItem } from '../scenes/sceneItems';
import { sceneFor } from '../scenes/sceneModel';
import { removeSceneItem } from '../state/deletions';
import { useStudioStore } from '../state/studio';
import { editStage, useUiStore, type StageKey } from '../state/ui';
import { SOURCE_KINDS } from './catalog';

/** The ones people add first, one click away. */
const QUICK = ['camera', 'screen', 'window', 'image', 'web', 'text'];
const quick = SOURCE_KINDS.filter((k) => QUICK.includes(k.id));

/** A row being dragged over another: the line shows above or below it. */
type DropAt = { id: string; above: boolean };

/** Its editor: text and visualizers open their panel on it; the rest show their toolbar on the picture. */
function useEditItem(): (sceneId: string, it: SceneItem, stage: StageKey) => void {
  const select = useUiStore((s) => s.select);
  const openDrawer = useUiStore((s) => s.openDrawer);
  return (sceneId, it, stage) => {
    select({ sceneId, itemId: it.id, stage });
    if (it.type === 'text') openDrawer('text');
    if (it.type === 'visualizer') openDrawer('visualizer');
  };
}

/**
 * What the scene being worked on holds, laid out like OBS and Prism: one compact row per source
 * (front first) with its kind, name, an on-air tally, and show / lock always at the right; drag
 * to reorder, double-click to edit, ⋯ or right-click for the rest. Under the list, OBS's toolbar acts
 * on the selected source (remove, edit, up, down); adding is the header's +.
 */
export function SourcesDock() {
  const studioMode = useStudioStore((s) => s.studioMode);
  const sceneId = useStudioStore((s) => sceneFor(s, 'edit'));
  const scene = useStudioStore((s) => s.scenes.find((x) => x.id === sceneId));
  const items = useStudioStore((s) => s.items[sceneId] ?? NO_ITEMS);
  const moveItem = useStudioStore((s) => s.moveItem);
  const openPicker = useUiStore((s) => s.openSourcePicker);
  const openDrawer = useUiStore((s) => s.openDrawer);
  const selectedId = useUiStore((s) =>
    s.selected?.sceneId === sceneId ? s.selected.itemId : null,
  );
  const edit = useEditItem();
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<DropAt | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const stage = editStage(studioMode);

  if (items.length === 0) {
    return (
      <div className="flex h-full flex-col gap-2.5 p-3">
        <div className="px-0.5">
          <div className="truncate text-[12.5px] font-medium">
            Nothing in {scene?.name ?? 'this scene'} yet
          </div>
          <div className="text-[11.5px] text-ink-3">Add media, text, or a camera or screen.</div>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-1.5">
          {quick.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => (k.opens ? openDrawer(k.opens) : openPicker(k.id))}
              className="surface-raised flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11.5px] text-ink-2 transition hover:border-line-strong hover:text-ink"
            >
              <k.icon size={14} className="shrink-0 text-ink-3" strokeWidth={1.8} />
              <span className="truncate">{k.name.split(' /')[0]}</span>
              {k.opens && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-ok" />}
            </button>
          ))}
        </div>
      </div>
    );
  }

  /** Drop the dragged row above (in front of) or below (behind) another. */
  const drop = (target: DropAt): void => {
    if (!dragging || dragging === target.id) return;
    const rest = items.filter((it) => it.id !== dragging);
    const i = rest.findIndex((it) => it.id === target.id);
    if (i >= 0) moveItem(sceneId, dragging, target.above ? i + 1 : i);
  };
  const endDrag = (): void => {
    setDragging(null);
    setDropAt(null);
  };
  // The selected source, and where it sits (items are back to front: up = towards the front).
  const at = selectedId ? items.findIndex((it) => it.id === selectedId) : -1;
  const chosen = at >= 0 ? items[at] : undefined;

  return (
    <div className="flex h-full flex-col">
      <ul className="flex flex-1 flex-col overflow-y-auto px-1.5 py-1" aria-label="Sources">
        {[...items].reverse().map((it) => (
          <SourceRow
            key={it.id}
            item={it}
            sceneId={sceneId}
            stage={stage}
            selected={selectedId === it.id}
            dragging={dragging === it.id}
            dropLine={dropAt?.id === it.id && dragging !== it.id ? dropAt.above : null}
            menuOpen={menuFor === it.id}
            setMenuOpen={(open) => setMenuFor(open ? it.id : null)}
            renaming={renaming === it.id}
            setRenaming={(on) => setRenaming(on ? it.id : null)}
            onDragStart={() => setDragging(it.id)}
            onDragOver={(above) => setDropAt({ id: it.id, above })}
            onDrop={(above) => {
              drop({ id: it.id, above });
              endDrag();
            }}
            onDragEnd={endDrag}
          />
        ))}
      </ul>
      <div className="flex shrink-0 items-center gap-0.5 border-t border-line px-1.5 py-1">
        {/* OBS's toolbar: acts on the selected source. */}
        <IconButton
          icon={Minus}
          label="Remove selected"
          size="sm"
          disabled={!chosen}
          onClick={() => chosen && void removeSceneItem(sceneId, chosen.id)}
        />
        <IconButton
          icon={Settings2}
          label="Edit selected"
          size="sm"
          disabled={!chosen}
          onClick={() => chosen && edit(sceneId, chosen, stage)}
        />
        <IconButton
          icon={ArrowUp}
          label="Move up (to the front)"
          size="sm"
          disabled={!chosen || at === items.length - 1}
          onClick={() => chosen && moveItem(sceneId, chosen.id, at + 1)}
        />
        <IconButton
          icon={ArrowDown}
          label="Move down (to the back)"
          size="sm"
          disabled={!chosen || at === 0}
          onClick={() => chosen && moveItem(sceneId, chosen.id, at - 1)}
        />
        <Divider className="mx-1" />
        {/* Quick adds, one click into their panels (the header's + lists every kind). */}
        <IconButton
          icon={Webcam}
          label="Add a camera"
          size="sm"
          onClick={() => openDrawer('cameras')}
        />
        <IconButton icon={Image} label="Add media" size="sm" onClick={() => openDrawer('media')} />
        <IconButton icon={Type} label="Add text" size="sm" onClick={() => openDrawer('text')} />
      </div>
    </div>
  );
}

interface RowProps {
  item: SceneItem;
  sceneId: string;
  stage: StageKey;
  selected: boolean;
  dragging: boolean;
  /** Where the drop line shows: true above, false below, null none. */
  dropLine: boolean | null;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  renaming: boolean;
  setRenaming: (on: boolean) => void;
  onDragStart: () => void;
  onDragOver: (above: boolean) => void;
  onDrop: (above: boolean) => void;
  onDragEnd: () => void;
}

function SourceRow({
  item: it,
  sceneId,
  stage,
  selected,
  dragging,
  dropLine,
  menuOpen,
  setMenuOpen,
  renaming,
  setRenaming,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: RowProps) {
  const update = useStudioStore((s) => s.updateItem);
  const onAir = useStudioStore((s) => isOnAir(s, sceneId, it.id));
  const select = useUiStore((s) => s.select);
  const edit = useEditItem();
  const row = useRef<HTMLLIElement>(null);
  const show = visibilityAction(it);
  const locked = it.locked === true;

  const pick = (): void => select({ sceneId, itemId: it.id, stage });
  const above = (e: DragEvent<HTMLElement>): boolean => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientY < r.top + r.height / 2;
  };
  const onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    pick();
    setMenuOpen(true);
  };

  return (
    <li
      ref={row}
      draggable={!renaming}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', it.id);
        onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOver(above(e));
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(above(e));
      }}
      onDragEnd={onDragEnd}
      onContextMenu={onContextMenu}
      className={cn('relative', dragging && 'opacity-40')}
    >
      {dropLine !== null && (
        <span
          className={cn(
            'pointer-events-none absolute inset-x-1 z-10 h-0.5 rounded-full bg-accent',
            dropLine ? '-top-px' : '-bottom-px',
          )}
        />
      )}
      <div
        className={cn(
          'flex h-8 items-center gap-0.5 rounded-md pr-0.5 pl-2 transition',
          selected ? 'bg-accent/20 text-ink' : 'hover:bg-white/[0.04]',
        )}
      >
        {renaming ? (
          // The name field takes the row's place (an input can't sit inside a button).
          <div className="flex h-full min-w-0 flex-1 items-center gap-2">
            {createElement(itemIcon(it), { size: 14, className: 'shrink-0 text-ink-3' })}
            <RenameField item={it} sceneId={sceneId} done={() => setRenaming(false)} />
          </div>
        ) : (
          <button
            type="button"
            onClick={pick}
            onDoubleClick={() => edit(sceneId, it, stage)}
            data-tip={itemDetail(it)}
            className={cn(
              'flex h-full min-w-0 flex-1 items-center gap-2 text-left',
              !it.visible && 'opacity-45',
            )}
          >
            {createElement(itemIcon(it), { size: 14, className: 'shrink-0 text-ink-3' })}
            <span className="min-w-0 truncate text-[12.5px]">{itemLabel(it)}</span>
            {onAir && (
              <span
                className="size-1.5 shrink-0 rounded-full bg-live"
                data-tip="On Live: viewers see it"
                aria-label="On Live"
              />
            )}
          </button>
        )}
        <IconButton
          icon={it.visible ? Eye : EyeOff}
          label={show.label}
          size="sm"
          className={cn(!it.visible && 'text-ink-3')}
          onClick={() => update(sceneId, it.id, { visible: !it.visible })}
        />
        <IconButton
          icon={locked ? Lock : LockOpen}
          label={locked ? 'Unlock' : 'Lock in place'}
          size="sm"
          active={locked}
          className={cn(!locked && 'text-ink-3 opacity-60 hover:opacity-100')}
          onClick={() => update(sceneId, it.id, { locked: !locked })}
        />
        <IconButton
          icon={MoreHorizontal}
          label="Options"
          size="sm"
          active={menuOpen}
          onClick={() => {
            if (!menuOpen) pick();
            setMenuOpen(!menuOpen);
          }}
        />
      </div>
      <RowMenu
        item={it}
        sceneId={sceneId}
        anchor={row}
        open={menuOpen}
        setOpen={setMenuOpen}
        onEdit={() => edit(sceneId, it, stage)}
        onRename={() => setRenaming(true)}
      />
    </li>
  );
}

/** The name in place: Enter or leaving keeps it, Escape doesn't; empty goes back to the default. */
function RenameField({
  item,
  sceneId,
  done,
}: {
  item: SceneItem;
  sceneId: string;
  done: () => void;
}) {
  const update = useStudioStore((s) => s.updateItem);
  const fallback = defaultLabel(item);
  const cancelled = useRef(false);
  const commit = (value: string): void => {
    if (!cancelled.current) {
      const label = value.trim().slice(0, 80);
      update(sceneId, item.id, { label: label === fallback ? '' : label });
    }
    done();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') e.currentTarget.blur();
    if (e.key === 'Escape') {
      cancelled.current = true;
      e.currentTarget.blur();
    }
  };
  return (
    <input
      autoFocus
      defaultValue={itemLabel(item)}
      placeholder={fallback}
      maxLength={80}
      aria-label="Name"
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={onKey}
      onBlur={(e) => commit(e.currentTarget.value)}
      className="h-6 min-w-0 flex-1 rounded-[4px] bg-black/40 px-1 text-[12.5px] text-ink ring-1 ring-accent outline-none"
    />
  );
}

/** ⋯ or right-click on a source: everything else it can do. */
function RowMenu({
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

export function SourcesActions() {
  const open = useUiStore((s) => s.openSourcePicker);
  return <IconButton icon={Plus} label="Add source" size="sm" onClick={() => open()} />;
}
