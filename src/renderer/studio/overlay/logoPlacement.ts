import { clamp } from '../lib/math';

/**
 * Where the logo sits on the stream picture. Positions are fractions of the picture (0–1), so the
 * same placement works at any output size. A logo is either pinned to one of nine anchors (it
 * stays in its corner when its size changes) or placed freely by dragging.
 */

export const ANCHORS = [
  'top-left',
  'top',
  'top-right',
  'left',
  'center',
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
] as const;
export type Anchor = (typeof ANCHORS)[number];

export interface LogoPlacement {
  /** Pinned anchor, or null when placed freely at (x, y). */
  anchor: Anchor | null;
  /** Top-left corner when placed freely, as fractions of the picture. */
  x: number;
  y: number;
  /** Width as a fraction of the picture's width. */
  size: number;
  /** Gap from the picture's edge for anchored logos, as a fraction of the picture's width. */
  margin: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Output pictures are 16:9 (vertical output arrives later). */
export const STAGE_ASPECT = 16 / 9;

/** Snap distance while dragging, as a fraction of the picture. */
const SNAP = 0.025;

/** Between 0 and `max` (0 when `max` is below it: something wider than the picture). */
const within = (n: number, max: number): number => clamp(n, 0, Math.max(max, 0));

/** The logo's height as a fraction of the picture's height, from its width and own shape. */
function heightOf(size: number, imageAspect: number): number {
  return size * imageAspect * STAGE_ASPECT;
}

/** Top-left of a box of size w×h pinned to an anchor, `margin` (of the width) from the edges. */
function anchorPoint(
  anchor: Anchor,
  w: number,
  h: number,
  margin: number,
): { x: number; y: number } {
  const my = margin * STAGE_ASPECT;
  const col = anchor.endsWith('left') ? 0 : anchor.endsWith('right') ? 2 : 1;
  const row = anchor.startsWith('top') ? 0 : anchor.startsWith('bottom') ? 2 : 1;
  const x = [margin, (1 - w) / 2, 1 - w - margin][col] ?? 0;
  const y = [my, (1 - h) / 2, 1 - h - my][row] ?? 0;
  return { x, y };
}

/**
 * The logo's box on the picture. `imageAspect` is the logo's height / width.
 */
export function logoBox(p: LogoPlacement, imageAspect: number): Box {
  const w = p.size;
  const h = heightOf(p.size, imageAspect);
  const at = p.anchor ? anchorPoint(p.anchor, w, h, p.margin) : { x: p.x, y: p.y };
  return { x: within(at.x, 1 - w), y: within(at.y, 1 - h), w, h };
}

/**
 * Where a dragged logo lands: pinned to an anchor when its corner comes within snapping distance
 * of one, otherwise free (kept inside the picture).
 */
export function dropLogo(
  p: LogoPlacement,
  imageAspect: number,
  x: number,
  y: number,
): LogoPlacement {
  const w = p.size;
  const h = heightOf(p.size, imageAspect);
  for (const anchor of ANCHORS) {
    const a = anchorPoint(anchor, w, h, p.margin);
    if (Math.abs(a.x - x) < SNAP && Math.abs(a.y - y) < SNAP * STAGE_ASPECT) {
      // Kept inside the picture even when the box is bigger than it (a tall phone camera).
      return { ...p, anchor, x: within(a.x, 1 - w), y: within(a.y, 1 - h) };
    }
  }
  return { ...p, anchor: null, x: within(x, 1 - w), y: within(y, 1 - h) };
}
