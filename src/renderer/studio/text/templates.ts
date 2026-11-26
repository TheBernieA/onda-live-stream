import type { LogoPlacement } from '../overlay/logoPlacement';
import { titleLength } from '../platforms/platforms';

export const TEXT_TEMPLATES = [
  'news-lower',
  'minimal-lower',
  'ticker',
  'marquee',
  'title',
] as const;
export type TextTemplateId = (typeof TEXT_TEMPLATES)[number];

export interface TextTemplate {
  name: string;
  blurb: string;
  /** Height / width of its box. */
  aspect: number;
  /** Where it goes when first added. */
  placement: LogoPlacement;
  /** It scrolls (speed applies). */
  marquee: boolean;
  /** It has a second line. */
  subtitle: boolean;
  defaults: { title: string; subtitle: string };
}

const at = (anchor: LogoPlacement['anchor'], size: number, margin = 0.03): LogoPlacement => ({
  anchor,
  x: 0,
  y: 0,
  size,
  margin,
});

export const TEMPLATES: Record<TextTemplateId, TextTemplate> = {
  'news-lower': {
    name: 'News lower third',
    blurb: 'A headline bar with a line under it, like the news.',
    aspect: 0.16,
    placement: at('bottom-left', 0.52),
    marquee: false,
    subtitle: true,
    defaults: { title: 'Breaking: Onda goes live', subtitle: 'Streaming everywhere at once' },
  },
  'minimal-lower': {
    name: 'Name and role',
    blurb: 'Your name with a short line under it.',
    aspect: 0.14,
    placement: at('bottom-left', 0.36),
    marquee: false,
    subtitle: true,
    defaults: { title: 'Your name', subtitle: 'Creator · Host' },
  },
  ticker: {
    name: 'News ticker',
    blurb: 'A full-width bar of scrolling text with a label.',
    aspect: 0.045,
    placement: at('bottom', 1, 0),
    marquee: true,
    subtitle: true,
    defaults: {
      title: 'Thanks for watching! Follow for more streams every week · New merch is out now',
      subtitle: 'LIVE',
    },
  },
  marquee: {
    name: 'Scrolling text',
    blurb: 'Text that glides across the screen, no background.',
    aspect: 0.06,
    placement: at('top', 1, 0.01),
    marquee: true,
    subtitle: false,
    defaults: { title: 'Welcome to the stream! Say hi in the chat 👋', subtitle: '' },
  },
  title: {
    name: 'Title card',
    blurb: 'A big centred title with a line under it.',
    aspect: 0.22,
    placement: at('center', 0.62),
    marquee: false,
    subtitle: true,
    defaults: { title: 'Starting soon', subtitle: 'Grab a drink, we’re about to begin' },
  },
};

/**
 * Seconds for one pass of scrolling text: longer text takes longer, so it reads at the same
 * pace; `speed` scales it (1 = normal, 2 = twice as fast).
 */
export function marqueeSeconds(text: string, speed: number): number {
  const chars = Math.max(12, titleLength(text));
  return Math.round(((chars * 0.32) / Math.min(Math.max(speed, 0.25), 4)) * 10) / 10;
}
