import type { Rect } from './placeTip';

const GAP = 8;
const MARGIN = 8;

/**
 * Where a popover of size `panel` goes against its trigger: below it (or above, when there's no
 * room below and more above), lined up with its start or end edge, always inside the window.
 * When neither side has room, it goes where there's more and its height is capped to fit.
 */
export function placePopover(
  trigger: Rect,
  panel: { width: number; height: number },
  o: { side: 'bottom' | 'top'; align: 'start' | 'end' },
  view: { width: number; height: number },
): { left: number; top: number; side: 'bottom' | 'top'; maxHeight: number } {
  const roomBelow = view.height - MARGIN - (trigger.top + trigger.height + GAP);
  const roomAbove = trigger.top - GAP - MARGIN;
  const fits = (s: 'bottom' | 'top'): boolean =>
    panel.height <= (s === 'bottom' ? roomBelow : roomAbove);
  const other = o.side === 'bottom' ? 'top' : 'bottom';
  const side = fits(o.side)
    ? o.side
    : fits(other)
      ? other
      : roomBelow >= roomAbove
        ? 'bottom'
        : 'top';
  const maxHeight = Math.max(80, side === 'bottom' ? roomBelow : roomAbove);
  const height = Math.min(panel.height, maxHeight);

  const top = side === 'bottom' ? trigger.top + trigger.height + GAP : trigger.top - GAP - height;
  const wanted = o.align === 'start' ? trigger.left : trigger.left + trigger.width - panel.width;
  const left = Math.min(Math.max(MARGIN, wanted), view.width - MARGIN - panel.width);
  return { left: Math.max(MARGIN, left), top, side, maxHeight };
}
