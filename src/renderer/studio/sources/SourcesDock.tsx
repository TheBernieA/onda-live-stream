import {
  createElement,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Image,
  Lock,
  LockOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  Radio,
  SlidersHorizontal,
  TextCursorInput,
  Trash,
  Type,
  Webcam,
} from 'lucide-react';
import { Button, IconButton } from '../components/Button';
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
import { editStage, useUiStore } from '../state/ui';
import { SOURCE_KINDS } from './catalog';

/** The ones people add first, one click away. */
const QUICK = ['camera', 'screen', 'window', 'image', 'web', 'text'];
const quick = SOURCE_KINDS.filter((k) => QUICK.includes(k.id));

/** A row being dragged over another: the line shows above or below it. */
type DropAt = { id: string; above: boolean };

/**
 * What the scene being worked on holds, front first (like OBS and Prism): each row shows its
 * kind, name and a detail line, an on-air tally, and lock / show; drag to reorder, double-click
 * to edit, right-click or ⋯ for the rest.
 */
export function SourcesDock() {
  const studioMode = useStudioStore((s) => s.studioMode);
  const sceneId = useStudioStore((s) => sceneFor(s, 'edit'));
  const scene = useStudioStore((s) => s.scenes.find((x) => x.id === sceneId));
  const items = useStudioStore((s) => s.items[sceneId] ?? NO_ITEMS);
  const moveItem = useStudioStore((s) => s.moveItem);
  const openPicker = useUiStore((s) => s.openSourcePicker);
  const openDrawer = useUiStore((s) => s.openDrawer);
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
        <Button
          size="sm"
          variant="ghost"
          icon={Plus}
          onClick={() => openPicker()}
          className="self-start"
        >
          All sources
        </Button>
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

  return (
    <div className="flex h-full flex-col">
      <ul className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-1.5" aria-label="Sources">
        {[...items].reverse().map((it) => (
          <SourceRow
            key={it.id}
            item={it}
            sceneId={sceneId}
            stage={stage}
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
      <div className="flex shrink-0 items-center gap-1 border-t border-line p-2">
        {/* Icons only, so the row fits a narrow panel; the tooltip names each. */}
        <IconButton icon={Webcam} label="Add a camera" onClick={() => openDrawer('cameras')} />
        <IconButton icon={Image} label="Add media" onClick={() => openDrawer('media')} />
        <IconButton icon={Type} label="Add text" onClick={() => openDrawer('text')} />
        <Button
          size="sm"
          variant="primary"
          icon={Plus}
          onClick={() => openPicker()}
          className="ml-auto"
        >
          Add source
        </Button>
      </div>
    </div>
  );
}

interface RowProps {
  item: SceneItem;
  sceneId: string;
  stage: ReturnType<typeof editStage>;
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
  const selected = useUiStore(
    (s) => s.selected?.sceneId === sceneId && s.selected.itemId === it.id,
  );
  const select = useUiStore((s) => s.select);
  const openDrawer = useUiStore((s) => s.openDrawer);
  const show = visibilityAction(it);
  const locked = it.locked === true;

  const pick = (): void => select({ sceneId, itemId: it.id, stage });
  /** Its editor: text opens the Text panel on it; the rest show their toolbar on the picture. */
  const edit = (): void => {
    pick();
    if (it.type === 'text') openDrawer('text');
  };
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
            'pointer-events-none absolute inset-x-2 z-10 h-0.5 rounded-full bg-accent',
            dropLine ? '-top-px' : '-bottom-px',
          )}
        />
      )}
      <div
        className={cn(
          'group flex h-11 items-center gap-1 rounded-[10px] pr-1 pl-0.5 transition',
          selected ? 'bg-accent/15 text-ink' : 'hover:bg-white/[0.04]',
        )}
      >
        <GripVertical
          size={13}
          aria-hidden
          className="shrink-0 cursor-grab text-ink-3 opacity-0 transition group-hover:opacity-100"
        />
        <button
          type="button"
          onClick={pick}
          onDoubleClick={edit}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-md bg-white/[0.05]',
              !it.visible && 'opacity-50',
            )}
          >
            {createElement(itemIcon(it), { size: 14, className: 'text-ink-2' })}
          </span>
          <span className={cn('min-w-0 flex-1', !it.visible && 'opacity-50')}>
            {renaming ? (
              <RenameField item={it} sceneId={sceneId} done={() => setRenaming(false)} />
            ) : (
              <span className="block truncate text-[12.5px] leading-tight">{itemLabel(it)}</span>
            )}
            <span className="block truncate text-[11px] leading-tight text-ink-3">
              {it.visible ? itemDetail(it) : `Hidden · ${itemDetail(it)}`}
            </span>
          </span>
        </button>
        {onAir && (
          <span
            className="mx-1 size-1.5 shrink-0 rounded-full bg-live"
            data-tip="On Live: viewers see it"
            aria-label="On Live"
          />
        )}
        <IconButton
          icon={locked ? Lock : LockOpen}
          label={locked ? 'Unlock' : 'Lock in place'}
          size="sm"
          active={locked}
          className={cn(!locked && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
          onClick={() => update(sceneId, it.id, { locked: !locked })}
        />
        <IconButton
          icon={it.visible ? Eye : EyeOff}
          label={show.label}
          size="sm"
          className={cn(!it.visible && 'text-ink-3')}
          onClick={() => update(sceneId, it.id, { visible: !it.visible })}
        />
        <RowMenu
          item={it}
          sceneId={sceneId}
          open={menuOpen}
          setOpen={setMenuOpen}
          onEdit={edit}
          onRename={() => setRenaming(true)}
        />
      </div>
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
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="h-5 w-full rounded-[4px] bg-black/40 px-1 text-[12.5px] leading-tight text-ink ring-1 ring-accent outline-none"
    />
  );
}

/** ⋯ (and right-click): everything else a source can do. */
function RowMenu({
  item: it,
  sceneId,
  open,
  setOpen,
  onEdit,
  onRename,
}: {
  item: SceneItem;
  sceneId: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  onEdit: () => void;
  onRename: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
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
  useDismiss(ref, open, close);
  const panel = useTopLayer<HTMLDivElement>(ref, open, { side: 'bottom', align: 'end' });
  const run = (f: () => void) => () => {
    close();
    f();
  };
  const show = visibilityAction(it);

  return (
    <div ref={ref} className="relative">
      <IconButton
        icon={MoreHorizontal}
        label="More"
        size="sm"
        active={open}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div
          ref={panel}
          popover="manual"
          role="menu"
          className={`animate-pop ${TOP_LAYER} w-56 overflow-auto rounded-2xl border border-line-strong bg-overlay p-1.5 text-ink shadow-(--shadow-float)`}
        >
          <MenuItem
            icon={it.type === 'text' ? Pencil : SlidersHorizontal}
            label={it.type === 'text' ? 'Edit text' : 'Edit on the picture'}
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
              hint={
                put === 'add' ? 'Only this, without sending the scene' : 'Live shows an older copy'
              }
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
            hint="Delete"
            tone="danger"
            onSelect={run(() => void removeSceneItem(sceneId, it.id))}
          />
        </div>
      )}
    </div>
  );
}

export function SourcesActions() {
  const open = useUiStore((s) => s.openSourcePicker);
  return <IconButton icon={Plus} label="Add source" size="sm" onClick={() => open()} />;
}
