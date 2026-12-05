import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { TextSceneItem } from '../scenes/sceneItems';
import { fontFamily } from './fonts';
import {
  customMetrics,
  marqueeProgress,
  marqueeSeconds,
  textLines,
  WEIGHT_VALUE,
} from './templates';

/** What a text graphic is drawn from (an item, or a draft not yet placed). */
export type TextLike = Pick<
  TextSceneItem,
  | 'template'
  | 'title'
  | 'subtitle'
  | 'accent'
  | 'speed'
  | 'font'
  | 'color'
  | 'align'
  | 'weight'
  | 'look'
>;

/**
 * A text graphic, drawn to fill its box (sizes are in container-height units, so it scales with
 * the box). Used on the stages and for the template previews.
 */
export function TextGraphic({ item }: { item: TextLike }) {
  const accent = item.accent || 'var(--accent)';
  const style = {
    '--tx-accent': accent,
    fontFamily: fontFamily(item.font),
  } as CSSProperties;
  const body = (() => {
    switch (item.template) {
      case 'custom':
        return <CustomText item={item} />;
      case 'news-lower':
        return (
          <div className="flex size-full flex-col">
            <div className="flex h-[58%] items-center bg-white pr-[3cqh] pl-[6cqh] text-[34cqh] leading-none font-extrabold text-[#101014]">
              <span className="mr-[5cqh] h-[62%] w-[6cqh] shrink-0 bg-(--tx-accent)" />
              <span className="truncate">{item.title}</span>
            </div>
            <div className="flex h-[42%] w-fit max-w-full items-center bg-(--tx-accent) px-[6cqh] text-[22cqh] leading-none font-semibold text-white">
              <span className="truncate">{item.subtitle}</span>
            </div>
          </div>
        );
      case 'minimal-lower':
        return (
          <div className="flex size-full items-stretch gap-[6cqh] [text-shadow:0_2px_12px_rgb(0_0_0_/_0.6)]">
            <span className="w-[4cqh] shrink-0 rounded-full bg-(--tx-accent)" />
            <div className="flex min-w-0 flex-col justify-center">
              <span className="truncate text-[40cqh] leading-tight font-bold text-white">
                {item.title}
              </span>
              <span className="truncate text-[24cqh] leading-tight font-medium text-white/80">
                {item.subtitle}
              </span>
            </div>
          </div>
        );
      case 'ticker':
        return (
          <div className="flex size-full items-stretch">
            <span className="flex shrink-0 items-center bg-(--tx-accent) px-[30cqh] text-[52cqh] font-extrabold tracking-wide text-white">
              {item.subtitle || 'LIVE'}
            </span>
            <Marquee item={item} className="bg-black/80 text-[52cqh] font-semibold text-white" />
          </div>
        );
      case 'marquee':
        return (
          <Marquee
            item={item}
            className="text-[64cqh] font-bold text-white [text-shadow:0_2px_14px_rgb(0_0_0_/_0.7)]"
          />
        );
      case 'brb':
        return (
          <div className="flex size-full items-center justify-center">
            <div className="flex h-full w-full items-center gap-[9cqh] rounded-[8cqh] bg-[#0b0c10]/80 px-[12cqh] shadow-[0_2cqh_10cqh_rgb(0_0_0/0.45)] ring-1 ring-white/10">
              <span className="flex h-[30cqh] shrink-0 items-center gap-[4cqh]" aria-hidden>
                <span className="h-full w-[7cqh] rounded-[2cqh] bg-(--tx-accent)" />
                <span className="h-full w-[7cqh] rounded-[2cqh] bg-(--tx-accent)" />
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[25cqh] leading-tight font-extrabold tracking-tight text-white">
                  {item.title}
                </span>
                <span className="mt-[2cqh] truncate text-[11cqh] font-medium text-white/70">
                  {item.subtitle}
                </span>
              </div>
            </div>
          </div>
        );
      case 'title':
        return (
          <div className="flex size-full flex-col items-center justify-center text-center [text-shadow:0_4px_24px_rgb(0_0_0_/_0.6)]">
            <span className="max-w-full truncate text-[40cqh] leading-tight font-extrabold tracking-tight text-white">
              {item.title}
            </span>
            <span className="mt-[4cqh] h-[3cqh] w-[24cqh] rounded-full bg-(--tx-accent)" />
            <span className="mt-[6cqh] max-w-full truncate text-[17cqh] font-medium text-white/85">
              {item.subtitle}
            </span>
          </div>
        );
    }
  })();
  return (
    <div className="size-full overflow-hidden [container-type:size]" style={style}>
      {body}
    </div>
  );
}

const ALIGN = { left: 'flex-start', center: 'center', right: 'flex-end' } as const;

/**
 * Custom text: the creator's lines, sized to fill the box (which follows the words:
 * templates.textAspect), in their colour, weight, alignment and look.
 */
function CustomText({ item }: { item: TextLike }) {
  const lines = textLines(item.title);
  const m = customMetrics(lines.length);
  const color = item.color || '#ffffff';
  const accent = item.accent || 'var(--accent)';
  const look = item.look;
  const words: CSSProperties = {
    color,
    fontWeight: WEIGHT_VALUE[item.weight],
    textAlign: item.align,
    lineHeight: 1.2,
    ...(look === 'shadow' ? { textShadow: '0 0.06em 0.35em rgb(0 0 0 / 0.65)' } : {}),
    ...(look === 'outline'
      ? { WebkitTextStroke: '0.07em rgb(0 0 0 / 0.85)', paintOrder: 'stroke fill' }
      : {}),
  };
  const boxed = look === 'box' || look === 'pill';
  return (
    <div
      className="flex size-full items-center"
      style={{ justifyContent: ALIGN[item.align], fontSize: `${m.fontPct}cqh` }}
    >
      <div
        className="flex max-w-full flex-col"
        style={{
          padding: `${m.padY} ${m.padX}`,
          alignItems: ALIGN[item.align],
          ...(boxed
            ? {
                background: accent,
                borderRadius: look === 'pill' ? (lines.length > 1 ? '0.7em' : '999px') : '0.18em',
                boxShadow: '0 0.15em 0.6em rgb(0 0 0 / 0.35)',
              }
            : {}),
        }}
      >
        {lines.map((line, i) => (
          <span key={i} className="max-w-full truncate" style={words}>
            {line || '\u00a0'}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Where a strip of scrolling text is now (its words twice: half its width is one pass). */
function placeStrip(el: HTMLElement, seconds: number): void {
  el.style.transform = `translateX(${(-50 * marqueeProgress(Date.now(), seconds)).toFixed(3)}%)`;
}

/**
 * Scrolling text: the words twice in a row, slid left by half, forever (seamless). Moved every
 * frame from the wall clock rather than by a CSS animation: on a Windows laptop the stream
 * window's animation clock ran fast and the ticker raced on the stream.
 */
function Marquee({ item, className }: { item: TextLike; className: string }): ReactNode {
  const seconds = marqueeSeconds(item.title, item.speed);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const step = (): void => {
      if (strip.current) placeStrip(strip.current, seconds);
      frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [seconds]);
  return (
    <div className={`flex min-w-0 flex-1 items-center overflow-hidden ${className}`}>
      <div ref={strip} className="flex shrink-0 whitespace-nowrap will-change-transform">
        <span className="pr-[2em] pl-[1em]">{item.title}</span>
        <span className="pr-[2em] pl-[1em]" aria-hidden>
          {item.title}
        </span>
      </div>
    </div>
  );
}
