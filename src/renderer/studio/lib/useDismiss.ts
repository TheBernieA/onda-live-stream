import { useEffect, type RefObject } from 'react';
import { isTypingTarget } from './keys';

/**
 * Close or let go of something (a popover, a menu, a selected item) on a click outside it or on
 * Escape. `within`: only clicks inside elements matching this count (e.g. the preview), so
 * clicks in panels keep it. `keepWhileTyping`: Escape from a field or a dialog leaves it be.
 */
export function useDismiss(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onDismiss: () => void,
  options: { within?: string; keepWhileTyping?: boolean } = {},
): void {
  const { within, keepWhileTyping = false } = options;
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent): void => {
      const t = e.target as Element | null;
      if (!t || ref.current?.contains(t)) return;
      if (within && !t.closest(within)) return;
      onDismiss();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      const t = e.target instanceof Element ? e.target : null;
      if (keepWhileTyping && (isTypingTarget(t) || t?.closest('dialog'))) return;
      onDismiss();
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, open, onDismiss, within, keepWhileTyping]);
}
