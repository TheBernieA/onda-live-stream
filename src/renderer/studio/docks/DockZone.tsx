import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { isDockId, type Zone } from '../layout/dockLayout';
import { cn } from '../lib/cn';
import { useDrag } from '../lib/useDrag';
import { useLayoutStore } from '../state/layout';
import { DockPanel } from './DockPanel';
import { DOCK_MIME } from './registry';

/**
 * One of the three dock zones. While a panel is dragged, the zone shows where it would land
 * (a glowing bar between panels) and an empty zone opens up as a drop target.
 */
export function DockZone({ zone }: { zone: Zone }) {
  const ids = useLayoutStore((s) => s.layout.zones[zone]);
  const size = useLayoutStore((s) => s.layout.sizes[zone]);
  const dragging = useLayoutStore((s) => s.dragging);
  const move = useLayoutStore((s) => s.move);
  const setDragging = useLayoutStore((s) => s.setDragging);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const row = zone === 'bottom';
  const collapsed = useLayoutStore((s) => s.layout.collapsed);
  // A side zone whose docks are all collapsed shrinks to slim tabs and gives the picture the room.
  const slim = !row && ids.length > 0 && ids.every((id) => collapsed.includes(id));

  const overPanel = (index: number) => (e: DragEvent<HTMLElement>) => {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const after = row ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    setDropAt(after ? index + 1 : index);
  };
  const overZone = (e: DragEvent<HTMLElement>): void => {
    if (!dragging) return;
    e.preventDefault();
    if (ids.length === 0) setDropAt(0);
  };
  const drop = (e: DragEvent<HTMLElement>): void => {
    const id = e.dataTransfer.getData(DOCK_MIME);
    if (isDockId(id) && dropAt !== null) move(id, zone, dropAt);
    setDropAt(null);
    setDragging(null);
  };

  if (ids.length === 0 && !dragging) return null;

  const empty = ids.length === 0;
  const style = empty || slim ? undefined : row ? { height: size } : { width: size };
  return (
    <div
      onDragOver={overZone}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null);
      }}
      onDrop={drop}
      style={style}
      className={cn(
        'relative flex min-h-0 min-w-0 shrink-0',
        empty &&
          cn(
            'rounded-(--radius-panel) border border-dashed transition-colors',
            row ? 'h-16' : 'w-16',
            dropAt === 0 ? 'border-accent bg-accent/10' : 'border-line-strong',
          ),
      )}
    >
      {/* Panels scroll inside the zone; the splitter stays outside so it is never clipped. */}
      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-1 gap-2',
          row ? 'flex-row' : 'flex-col overflow-y-auto',
        )}
      >
        {ids.map((id, i) => (
          <Slot key={id} row={row} active={dropAt === i}>
            <DockPanel id={id} row={row} strip={slim} onDragOver={overPanel(i)} />
          </Slot>
        ))}
        {!empty && dropAt === ids.length && <DropBar row={row} />}
      </div>
      {!empty && !slim && <Splitter zone={zone} />}
    </div>
  );
}

function Slot({ row, active, children }: { row: boolean; active: boolean; children: ReactNode }) {
  return (
    <>
      {active && <DropBar row={row} />}
      {children}
    </>
  );
}

function DropBar({ row }: { row: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'accent-gradient shrink-0 rounded-full shadow-[0_0_14px_var(--accent)]',
        row ? 'w-1' : 'h-1',
      )}
    />
  );
}

const EDGE: Record<Zone, string> = {
  right: '-left-[5px] top-0 h-full w-2 cursor-col-resize',
  bottom: '-top-[5px] left-0 w-full h-2 cursor-row-resize',
};

/** Drag the zone's inner edge to resize it. */
function Splitter({ zone }: { zone: Zone }) {
  const resize = useLayoutStore((s) => s.resize);
  const start = useRef(0);
  const onPointerDown = useDrag(
    (dx, dy) => {
      const from = start.current;
      resize(zone, zone === 'right' ? from - dx : from - dy);
    },
    () => {
      start.current = useLayoutStore.getState().layout.sizes[zone];
    },
  );
  return (
    <div
      role="separator"
      aria-orientation={zone === 'bottom' ? 'horizontal' : 'vertical'}
      onPointerDown={onPointerDown}
      className={cn('group/split absolute z-10 flex items-center justify-center', EDGE[zone])}
    >
      <div
        className={cn(
          'rounded-full bg-accent opacity-0 transition-opacity group-hover/split:opacity-70',
          zone === 'bottom' ? 'h-0.5 w-10' : 'h-10 w-0.5',
        )}
      />
    </div>
  );
}
