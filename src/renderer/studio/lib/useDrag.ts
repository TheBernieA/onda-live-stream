import {
  useCallback,
  useLayoutEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';

/**
 * Pointer dragging (splitters, faders, knobs, the logo on the preview). `onMove` gets the
 * distance from where the drag started; the pointer is captured so a fast drag never escapes.
 */
export function useDrag(
  onMove: (dx: number, dy: number, e: PointerEvent) => void,
  onStart?: (e: ReactPointerEvent<HTMLElement>) => void,
  onEnd?: () => void,
): (e: ReactPointerEvent<HTMLElement>) => void {
  const handlers = useRef({ onMove, onStart, onEnd });
  useLayoutEffect(() => {
    handlers.current = { onMove, onStart, onEnd };
  });
  return useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const y0 = e.clientY;
    handlers.current.onStart?.(e);
    const move = (ev: PointerEvent): void =>
      handlers.current.onMove(ev.clientX - x0, ev.clientY - y0, ev);
    const up = (): void => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      handlers.current.onEnd?.();
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }, []);
}
