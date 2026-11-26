import type { CSSProperties, ReactNode } from 'react';
import type { TextSceneItem } from '../scenes/sceneItems';
import { marqueeSeconds } from './templates';

type TextLike = Pick<TextSceneItem, 'template' | 'title' | 'subtitle' | 'accent' | 'speed'>;

/**
 * A text graphic, drawn to fill its box (sizes are in container-height units, so it scales with
 * the box). Used on the stages and for the template previews.
 */
export function TextGraphic({ item }: { item: TextLike }) {
  const accent = item.accent || 'var(--accent)';
  const style = { '--tx-accent': accent } as CSSProperties;
  const body = (() => {
    switch (item.template) {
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

/** Scrolling text: the words twice in a row, slid left by half, forever (seamless). */
function Marquee({ item, className }: { item: TextLike; className: string }): ReactNode {
  const seconds = marqueeSeconds(item.title, item.speed);
  return (
    <div className={`flex min-w-0 flex-1 items-center overflow-hidden ${className}`}>
      <div
        className="flex shrink-0 whitespace-nowrap"
        style={{ animation: `marquee ${seconds}s linear infinite` }}
      >
        <span className="pr-[2em] pl-[1em]">{item.title}</span>
        <span className="pr-[2em] pl-[1em]" aria-hidden>
          {item.title}
        </span>
      </div>
    </div>
  );
}
