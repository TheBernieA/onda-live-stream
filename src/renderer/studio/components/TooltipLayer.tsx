import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { placeTip, type Rect, type TipSide } from '../lib/placeTip';

const DELAY_MS = 350;

interface Tip {
  text: string;
  rect: Rect;
  side: TipSide;
}

/**
 * Every tooltip in Onda. Any element with `data-tip` (and optionally `data-tip-side`: top,
 * right; bottom by default) shows it after a moment on hover or keyboard focus. Drawn once, in
 * the browser's top layer, so it's never clipped by a scrolling panel, never makes one scroll,
 * and shows above popups too.
 */
export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer = 0;
    let current: HTMLElement | null = null;
    const hide = (): void => {
      current = null;
      window.clearTimeout(timer);
      setTip(null);
    };
    const show = (t: HTMLElement): void => {
      current = t;
      window.clearTimeout(timer);
      setTip(null);
      timer = window.setTimeout(() => {
        const text = t.dataset.tip;
        if (!text || !t.isConnected || current !== t) return;
        const r = t.getBoundingClientRect();
        const side =
          t.dataset.tipSide === 'top' || t.dataset.tipSide === 'right'
            ? t.dataset.tipSide
            : 'bottom';
        setTip({
          text,
          rect: { left: r.left, top: r.top, width: r.width, height: r.height },
          side,
        });
      }, DELAY_MS);
    };
    const over = (e: PointerEvent): void => {
      const t = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null;
      if (t === current) return;
      if (t) show(t);
      else hide();
    };
    const focus = (e: FocusEvent): void => {
      if (e.target instanceof HTMLElement && e.target.matches('[data-tip]:focus-visible'))
        show(e.target);
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') hide();
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', hide);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('wheel', hide, { passive: true });
    document.addEventListener('keydown', key);
    window.addEventListener('blur', hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('wheel', hide);
      document.removeEventListener('keydown', key);
      window.removeEventListener('blur', hide);
    };
  }, []);

  // Measure, place, and put it on top of everything (re-shown each time so it's above any popup).
  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    if (node.matches(':popover-open')) node.hidePopover();
    if (!tip) return;
    node.showPopover();
    const at = placeTip(
      tip.rect,
      { width: node.offsetWidth, height: node.offsetHeight },
      tip.side,
      {
        width: window.innerWidth,
        height: window.innerHeight,
      },
    );
    node.style.left = `${at.left}px`;
    node.style.top = `${at.top}px`;
  }, [tip]);

  return (
    <div
      ref={el}
      popover="manual"
      role="tooltip"
      className="animate-tip pointer-events-none fixed inset-auto m-0 max-w-72 rounded-[7px] border-0 bg-[#1f1f29] px-2 py-[5px] text-[11.5px] leading-snug font-medium text-ink shadow-(--shadow-float)"
    >
      {tip?.text}
    </div>
  );
}
