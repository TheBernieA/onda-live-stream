import type { DragEvent } from 'react';
import { ChevronDown, GripVertical, X } from 'lucide-react';
import { IconButton } from '../components/Button';
import { FeatureBadge } from '../components/Badge';
import { FEATURES } from '../features';
import type { DockId } from '../layout/dockLayout';
import { cn } from '../lib/cn';
import { useLayoutStore } from '../state/layout';
import { DOCKS, DOCK_MIME } from './registry';

interface DockPanelProps {
  id: DockId;
  /** Panels in the bottom zone sit side by side; elsewhere they stack. */
  row: boolean;
  /** Show as a slim vertical tab when collapsed (bottom zone, or a side zone with all docks collapsed). */
  strip?: boolean;
  onDragOver: (e: DragEvent<HTMLElement>) => void;
}

export function DockPanel({ id, row, strip = false, onDragOver }: DockPanelProps) {
  const dock = DOCKS[id];
  const collapsed = useLayoutStore((s) => s.layout.collapsed.includes(id));
  const share = useLayoutStore((s) => s.layout.weights[id]) ?? dock.grow;
  const dragging = useLayoutStore((s) => s.dragging === id);
  const setDragging = useLayoutStore((s) => s.setDragging);
  const toggleCollapsed = useLayoutStore((s) => s.toggleCollapsed);
  const hide = useLayoutStore((s) => s.hide);
  const { Body, Actions, icon: Icon } = dock;

  const startDrag = (e: DragEvent<HTMLElement>): void => {
    e.dataTransfer.setData(DOCK_MIME, id);
    e.dataTransfer.effectAllowed = 'move';
    setDragging(id);
  };

  if (collapsed && (row || strip)) {
    return (
      <section
        aria-label={dock.title}
        onDragOver={onDragOver}
        className="flex w-10 shrink-0 flex-col items-center gap-2 rounded-(--radius-panel) surface py-2"
      >
        <IconButton
          icon={ChevronDown}
          label={`Expand ${dock.title}`}
          size="sm"
          className="-rotate-90"
          onClick={() => toggleCollapsed(id)}
        />
        <div
          draggable
          onDragStart={startDrag}
          onDragEnd={() => setDragging(null)}
          className="flex cursor-grab items-center gap-2 text-xs font-semibold text-ink-2 [writing-mode:vertical-rl]"
        >
          <Icon size={14} className="rotate-90" />
          {dock.title}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={dock.title}
      onDragOver={onDragOver}
      data-dock={id}
      style={collapsed ? undefined : { flexGrow: share }}
      className={cn(
        'group/dock flex min-h-0 min-w-0 flex-col overflow-hidden rounded-(--radius-panel) surface transition-opacity',
        collapsed ? 'shrink-0' : row ? 'min-w-56 basis-0' : 'min-h-28 basis-0',
        dragging && 'opacity-40',
      )}
    >
      <header
        draggable
        onDragStart={startDrag}
        onDragEnd={() => setDragging(null)}
        onDoubleClick={() => toggleCollapsed(id)}
        className="flex h-10 shrink-0 cursor-grab items-center gap-2 border-b border-line pr-1.5 pl-1 active:cursor-grabbing"
      >
        <GripVertical
          size={14}
          className="text-ink-3 opacity-0 transition group-hover/dock:opacity-100"
        />
        <Icon size={15} className="-ml-1 text-ink-2" />
        <h2 className="truncate text-[12.5px] font-semibold tracking-tight">{dock.title}</h2>
        {/* Only a panel that can't be used yet says so; "preview" panels work in the studio. */}
        {dock.feature && FEATURES[dock.feature].status === 'soon' && (
          <FeatureBadge id={dock.feature} />
        )}
        <div className="ml-auto flex items-center gap-0.5">
          {Actions && !collapsed && <Actions />}
          {/* Collapse and hide appear on hover, leaving the title room in narrow panels. */}
          <div className="flex items-center gap-0.5 opacity-0 transition group-focus-within/dock:opacity-100 group-hover/dock:opacity-100">
            <IconButton
              icon={ChevronDown}
              label={collapsed ? 'Expand' : 'Collapse'}
              size="sm"
              className={cn('transition-transform', collapsed && '-rotate-90')}
              onClick={() => toggleCollapsed(id)}
            />
            <IconButton icon={X} label="Hide panel" size="sm" onClick={() => hide(id)} />
          </div>
        </div>
      </header>
      {!collapsed && <div className="min-h-0 flex-1 overflow-auto">{<Body />}</div>}
    </section>
  );
}
