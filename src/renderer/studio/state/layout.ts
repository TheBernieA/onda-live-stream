import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_LAYOUT,
  hideDock,
  moveDock,
  normalizeLayout,
  resizeZone,
  setWeights,
  showDock,
  toggleCollapsed,
  type DockId,
  type DockLayout,
  type Zone,
} from '../layout/dockLayout';
import { persisted } from '../lib/persisted';

const ids = z.array(z.string().max(40)).max(40);
const StoredLayoutSchema = z.object({
  zones: z.object({ left: ids.optional(), right: ids, bottom: ids }),
  hidden: ids,
  collapsed: ids,
  sizes: z.object({ right: z.number(), bottom: z.number() }),
  weights: z.record(z.string().max(40), z.number()).optional(),
  /** The channels row under the top bar is open. */
  channelsBar: z.boolean().optional(),
});

interface LayoutState {
  layout: DockLayout;
  channelsBar: boolean;
  toggleChannelsBar: () => void;
  /** The dock being dragged (drop targets light up while it is set). */
  dragging: DockId | null;
  setDragging: (id: DockId | null) => void;
  move: (id: DockId, zone: Zone, index: number) => void;
  hide: (id: DockId) => void;
  show: (id: DockId) => void;
  toggleCollapsed: (id: DockId) => void;
  resize: (zone: Zone, px: number) => void;
  /** Set the shares of docks beside a dragged divider. */
  setWeights: (pairs: readonly (readonly [DockId, number])[]) => void;
  reset: () => void;
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => {
      const apply = (f: (l: DockLayout) => DockLayout): void => {
        set((s) => ({ layout: f(s.layout) }));
      };
      return {
        layout: DEFAULT_LAYOUT,
        channelsBar: true,
        toggleChannelsBar: () => set((s) => ({ channelsBar: !s.channelsBar })),
        dragging: null,
        setDragging: (dragging) => set({ dragging }),
        move: (id, zone, index) => apply((l) => moveDock(l, id, zone, index)),
        hide: (id) => apply((l) => hideDock(l, id)),
        show: (id) => apply((l) => showDock(l, id)),
        toggleCollapsed: (id) => apply((l) => toggleCollapsed(l, id)),
        resize: (zone, px) => apply((l) => resizeZone(l, zone, px)),
        setWeights: (pairs) => apply((l) => setWeights(l, pairs)),
        reset: () => set({ layout: DEFAULT_LAYOUT }),
      };
    },
    persisted<LayoutState, typeof StoredLayoutSchema>(
      'layout',
      StoredLayoutSchema,
      (s) => ({ ...s.layout, channelsBar: s.channelsBar }),
      (saved) => ({ layout: normalizeLayout(saved), channelsBar: saved.channelsBar ?? true }),
    ),
  ),
);

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
