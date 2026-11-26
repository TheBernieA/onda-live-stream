/**
 * The dock workspace as plain data: which dock sits in which zone and in what order, which are
 * hidden or collapsed, and how big each zone is. Pure functions only, so the store stays thin and
 * every move is unit-tested.
 */

export const DOCK_IDS = ['scenes', 'sources', 'chat', 'guests', 'mixer', 'channel'] as const;
export type DockId = (typeof DOCK_IDS)[number];

/** Docks sit on the right or along the bottom (never the left: the picture gets the room). */
export type Zone = 'right' | 'bottom';

export interface DockLayout {
  zones: Record<Zone, DockId[]>;
  hidden: DockId[];
  collapsed: DockId[];
  /** Width of the right zone and height of the bottom zone, in px. */
  sizes: Record<Zone, number>;
  /**
   * Each dock's share of its zone (flex grow), once the divider beside it has been dragged.
   * Docks without one use their registry default.
   */
  weights: Partial<Record<DockId, number>>;
}

export const SIZE_LIMITS: Record<Zone, readonly [min: number, max: number]> = {
  right: [260, 500],
  bottom: [170, 440],
};

/** Where a dock goes when it is shown again or missing from a saved layout. */
const HOME_ZONE: Record<DockId, Zone> = {
  scenes: 'bottom',
  sources: 'bottom',
  chat: 'right',
  guests: 'right',
  mixer: 'bottom',
  channel: 'bottom',
};

/**
 * Docks that stay hidden until asked for (the channel window docked): hidden in the default
 * layout, and in layouts saved before they existed.
 */
const HIDDEN_UNTIL_USED: readonly DockId[] = ['channel'];

export const DEFAULT_LAYOUT: DockLayout = {
  zones: {
    right: ['chat', 'guests'],
    bottom: ['scenes', 'sources', 'mixer'],
  },
  hidden: ['channel'],
  collapsed: ['guests'],
  sizes: { right: 340, bottom: 270 },
  weights: {},
};

export const isDockId = (v: string): v is DockId => (DOCK_IDS as readonly string[]).includes(v);
const clamp = (n: number, [lo, hi]: readonly [number, number]): number =>
  Math.min(hi, Math.max(lo, n));

function without(l: DockLayout, id: DockId): DockLayout {
  return {
    ...l,
    zones: {
      right: l.zones.right.filter((d) => d !== id),
      bottom: l.zones.bottom.filter((d) => d !== id),
    },
    hidden: l.hidden.filter((d) => d !== id),
  };
}

/**
 * Put a dock at `index` in `zone` (shown, wherever it was). `index` counts positions in the zone
 * as it looks before the move, so dropping a dock "before the third panel" works whether it
 * came from above or from another zone.
 */
export function moveDock(l: DockLayout, id: DockId, zone: Zone, index: number): DockLayout {
  const from = l.zones[zone].indexOf(id);
  const target = from !== -1 && from < index ? index - 1 : index;
  const next = without(l, id);
  const list = [...next.zones[zone]];
  list.splice(Math.max(0, Math.min(target, list.length)), 0, id);
  return { ...next, zones: { ...next.zones, [zone]: list } };
}

export function hideDock(l: DockLayout, id: DockId): DockLayout {
  if (l.hidden.includes(id)) return l;
  const next = without(l, id);
  return { ...next, hidden: [...next.hidden, id] };
}

/** Show a hidden dock at the end of its home zone. */
export function showDock(l: DockLayout, id: DockId): DockLayout {
  if (!l.hidden.includes(id)) return l;
  const zone = HOME_ZONE[id];
  return moveDock(l, id, zone, l.zones[zone].length);
}

export function toggleCollapsed(l: DockLayout, id: DockId): DockLayout {
  const collapsed = l.collapsed.includes(id)
    ? l.collapsed.filter((d) => d !== id)
    : [...l.collapsed, id];
  return { ...l, collapsed };
}

export function resizeZone(l: DockLayout, zone: Zone, px: number): DockLayout {
  return { ...l, sizes: { ...l.sizes, [zone]: Math.round(clamp(px, SIZE_LIMITS[zone])) } };
}

/** What a saved layout may look like once it has been parsed as JSON of the right shape. */
export interface StoredLayout {
  /** Older versions also had a left zone: its docks go back to their home zone. */
  zones: Record<Zone, string[]> & { left?: string[] };
  hidden: string[];
  collapsed: string[];
  sizes: Record<Zone, number>;
  weights?: Record<string, number>;
}

/**
 * Make a saved layout safe to use: unknown and repeated docks are dropped, docks added since it
 * was saved go to their home zone, sizes are brought within limits.
 */
export function normalizeLayout(s: StoredLayout): DockLayout {
  const seen = new Set<DockId>();
  const keep = (ids: string[]): DockId[] =>
    ids.filter(isDockId).filter((id) => (seen.has(id) ? false : (seen.add(id), true)));
  const zones: Record<Zone, DockId[]> = {
    right: keep(s.zones.right),
    bottom: keep(s.zones.bottom),
  };
  const hidden = keep(s.hidden);
  for (const id of DOCK_IDS)
    if (!seen.has(id)) {
      if (HIDDEN_UNTIL_USED.includes(id)) hidden.push(id);
      else zones[HOME_ZONE[id]].push(id);
    }
  const sizes = {
    right: clamp(s.sizes.right, SIZE_LIMITS.right),
    bottom: clamp(s.sizes.bottom, SIZE_LIMITS.bottom),
  };
  const weights = Object.fromEntries(
    Object.entries(s.weights ?? {}).filter(
      ([id, w]) => isDockId(id) && Number.isFinite(w) && w > 0,
    ),
  );
  return { zones, hidden, collapsed: s.collapsed.filter(isDockId), sizes, weights };
}

export function setWeights(
  l: DockLayout,
  pairs: readonly (readonly [DockId, number])[],
): DockLayout {
  return { ...l, weights: { ...l.weights, ...Object.fromEntries(pairs) } };
}

/**
 * Dragging the divider between two neighbouring docks: their shares change so the first grows
 * by `delta` px and the second shrinks by as much, neither going below `minPx`. Their total
 * share stays the same, so the other docks in the zone don't move.
 */
export function splitShares(
  a: { share: number; px: number },
  b: { share: number; px: number },
  delta: number,
  minPx: number,
): [number, number] {
  const total = a.px + b.px;
  if (total <= 0) return [a.share, b.share];
  const lo = Math.min(minPx, total / 2);
  const aPx = Math.min(Math.max(a.px + delta, lo), total - lo);
  const shares = a.share + b.share;
  const aShare = (aPx / total) * shares;
  return [aShare, shares - aShare];
}
