import { useLayoutEffect, useRef, type RefObject } from 'react';
import { placePopover } from './placePopover';

/**
 * A panel (give the returned ref to an element with the `popover` attribute) shown in the
 * browser's top layer while `open`, placed against `anchor` and kept inside the window as either
 * moves or resizes. Nothing can cover or clip it: not a dock, a scroll area, or the stage's
 * rounded corners.
 */
export function useTopLayer<T extends HTMLElement>(
  anchor: RefObject<HTMLElement | null>,
  open: boolean,
  o: {
    side: 'bottom' | 'top';
    align: 'start' | 'end';
    /** Changes when the anchor moves without resizing (an item sent to another corner). */
    track?: string;
  },
): RefObject<T | null> {
  const { side, align, track } = o;
  const panel = useRef<T>(null);
  useLayoutEffect(() => {
    const el = panel.current;
    const at = anchor.current;
    if (!open || !el || !at) return;
    el.showPopover();
    const place = (): void => {
      el.style.maxHeight = '';
      const p = placePopover(
        at.getBoundingClientRect(),
        { width: el.offsetWidth, height: el.offsetHeight },
        { side, align },
        { width: window.innerWidth, height: window.innerHeight },
      );
      el.style.left = `${p.left}px`;
      el.style.top = `${p.top}px`;
      el.style.maxHeight = `${p.maxHeight}px`;
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(el);
    resized.observe(at);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      resized.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      if (el.isConnected && el.matches(':popover-open')) el.hidePopover();
    };
  }, [anchor, open, side, align, track]);
  return panel;
}

/** Classes every top-layer panel needs: undo the browser's popover box (centred, bordered). */
export const TOP_LAYER = 'fixed inset-auto m-0';
