import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { useDrag } from '../lib/useDrag';
import { dropLogo, logoBox, type LogoPlacement } from '../overlay/logoPlacement';

/**
 * Moving and resizing something placed on the picture (the logo, a scene item): while dragging
 * it shows where it would land (`live`, snapping to the nine spots); on release `commit` saves
 * it once. Positions are fractions of the stage.
 */
export function usePlacementDrag<P extends LogoPlacement>(
  placement: P,
  aspect: number,
  stage: RefObject<HTMLElement | null>,
  commit: (p: P) => void,
  /** Also called when a move starts (e.g. to select the item). */
  onGrab?: (e: ReactPointerEvent<HTMLElement>) => void,
): {
  live: P | null;
  onMove: (e: ReactPointerEvent<HTMLElement>) => void;
  onResize: (e: ReactPointerEvent<HTMLElement>) => void;
} {
  const [live, setLive] = useState<P | null>(null);
  const pending = useRef<P | null>(null);
  const start = useRef({ x: 0, y: 0, size: 0 });

  const stageSize = (): { w: number; h: number } => {
    const r = stage.current?.getBoundingClientRect();
    return { w: r?.width || 1, h: r?.height || 1 };
  };
  const show = (p: P): void => {
    pending.current = p;
    setLive(p);
  };
  const remember = (): void => {
    const b = logoBox(placement, aspect);
    start.current = { x: b.x, y: b.y, size: placement.size };
  };
  const release = (): void => {
    if (pending.current) commit(pending.current);
    pending.current = null;
    setLive(null);
  };

  const onMove = useDrag(
    (dx, dy) => {
      const { w, h } = stageSize();
      show(dropLogo(placement, aspect, start.current.x + dx / w, start.current.y + dy / h) as P);
    },
    (e) => {
      onGrab?.(e);
      remember();
    },
    release,
  );
  const onResize = useDrag(
    (dx) => {
      const { w } = stageSize();
      const size = Math.min(1, Math.max(0.05, start.current.size + dx / w));
      // Pinned things stay pinned (their corner holds); free ones keep their top-left.
      show(
        placement.anchor
          ? { ...placement, size }
          : { ...placement, anchor: null, x: start.current.x, y: start.current.y, size },
      );
    },
    (e) => {
      e.stopPropagation();
      remember();
    },
    release,
  );
  return { live, onMove, onResize };
}

/** The spot a dragged thing will snap to ("top right"), above it while dragging. */
export function AnchorBadge({ placement }: { placement: LogoPlacement | null }) {
  if (!placement?.anchor) return null;
  return (
    <span className="bg-accent pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-(--accent-ink)">
      {placement.anchor.replace('-', ' ')}
    </span>
  );
}
