export type TipSide = 'top' | 'bottom' | 'right';

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const GAP = 8;
const MARGIN = 8;

/**
 * Where a tooltip of size `tip` goes next to `target`: on the preferred side, or the opposite
 * one when there isn't room, and always inside the window (`view`).
 */
export function placeTip(
  target: Rect,
  tip: { width: number; height: number },
  side: TipSide,
  view: { width: number; height: number },
): { left: number; top: number; side: TipSide } {
  const below = target.top + target.height + GAP;
  const above = target.top - GAP - tip.height;
  let s = side;
  if (s === 'bottom' && below + tip.height > view.height - MARGIN && above >= MARGIN) s = 'top';
  else if (s === 'top' && above < MARGIN) s = 'bottom';
  else if (s === 'right' && target.left + target.width + GAP + tip.width > view.width - MARGIN)
    s = 'bottom';

  let left: number;
  let top: number;
  if (s === 'right') {
    left = target.left + target.width + GAP;
    top = target.top + target.height / 2 - tip.height / 2;
  } else {
    left = target.left + target.width / 2 - tip.width / 2;
    top = s === 'bottom' ? below : above;
  }
  const clamp = (v: number, size: number, max: number): number =>
    Math.min(Math.max(v, MARGIN), Math.max(MARGIN, max - size - MARGIN));
  return {
    left: clamp(left, tip.width, view.width),
    top: clamp(top, tip.height, view.height),
    side: s,
  };
}
