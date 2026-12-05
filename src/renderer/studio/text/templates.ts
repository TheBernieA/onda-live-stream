import type { LogoPlacement } from '../overlay/logoPlacement';
import { titleLength } from '../platforms/platforms';
import { fontFamily } from './fonts';
import type { TextMotion } from './motion';

export const TEXT_TEMPLATES = [
  'custom',
  'news-lower',
  'minimal-lower',
  'ticker',
  'marquee',
  'title',
  'brb',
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
  /** How it comes on and goes off when first added. */
  motion: TextMotion;
}

/** Custom text: how the words sit on the picture. */
export const TEXT_LOOKS = ['shadow', 'plain', 'outline', 'box', 'pill'] as const;
export type TextLook = (typeof TEXT_LOOKS)[number];
export const LOOK_LABEL: Record<TextLook, string> = {
  shadow: 'Shadow',
  plain: 'Plain',
  outline: 'Outline',
  box: 'Box',
  pill: 'Pill',
};
export const TEXT_ALIGNS = ['left', 'center', 'right'] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];
export const TEXT_WEIGHTS = ['regular', 'bold', 'black'] as const;
export type TextWeight = (typeof TEXT_WEIGHTS)[number];
export const WEIGHT_VALUE: Record<TextWeight, number> = { regular: 450, bold: 700, black: 900 };

/** Custom text keeps to a few lines (a box of words, not a document). */
export const MAX_LINES = 6;

const at = (anchor: LogoPlacement['anchor'], size: number, margin = 0.03): LogoPlacement => ({
  anchor,
  x: 0,
  y: 0,
  size,
  margin,
});

export const TEMPLATES: Record<TextTemplateId, TextTemplate> = {
  custom: {
    name: 'Custom text',
    blurb: 'Your own words: any font, colour, alignment and look.',
    // Follows its words (textAspect); this is for a line of about 16 characters.
    aspect: 0.16,
    placement: at('center', 0.4),
    marquee: false,
    subtitle: false,
    defaults: { title: 'Your text here', subtitle: '' },
    motion: 'fade',
  },
  'news-lower': {
    name: 'News lower third',
    blurb: 'A headline bar with a line under it, like the news.',
    aspect: 0.16,
    placement: at('bottom-left', 0.52),
    marquee: false,
    subtitle: true,
    defaults: { title: 'Breaking: Onda goes live', subtitle: 'Streaming everywhere at once' },
    motion: 'wipe',
  },
  'minimal-lower': {
    name: 'Name and role',
    blurb: 'Your name with a short line under it.',
    aspect: 0.14,
    placement: at('bottom-left', 0.36),
    marquee: false,
    subtitle: true,
    defaults: { title: 'Your name', subtitle: 'Creator · Host' },
    motion: 'rise',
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
    motion: 'rise',
  },
  marquee: {
    name: 'Scrolling text',
    blurb: 'Text that glides across the screen, no background.',
    aspect: 0.06,
    placement: at('top', 1, 0.01),
    marquee: true,
    subtitle: false,
    defaults: { title: 'Welcome to the stream! Say hi in the chat 👋', subtitle: '' },
    motion: 'fade',
  },
  title: {
    name: 'Title card',
    blurb: 'A big centred title with a line under it.',
    aspect: 0.22,
    placement: at('center', 0.62),
    marquee: false,
    subtitle: true,
    defaults: { title: 'Starting soon', subtitle: 'Grab a drink, we’re about to begin' },
    motion: 'pop',
  },
  brb: {
    name: 'Be right back',
    blurb: 'A calm card for a short break: a pause mark, a title and a line.',
    aspect: 0.3,
    placement: at('center', 0.5),
    marquee: false,
    subtitle: true,
    defaults: { title: 'Be right back', subtitle: 'Stay with us, we’ll be back in a moment' },
    motion: 'fade',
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

/**
 * How far through its pass scrolling text is (0–1) at wall-clock time `nowMs`: from the clock,
 * not the page's animation timeline, so it keeps its pace on every computer (an offscreen
 * stream window can run its animation clock fast or slow) and every window shows it at the same
 * place. Pure.
 */
export function marqueeProgress(nowMs: number, seconds: number): number {
  const period = Math.max(0.1, seconds) * 1000;
  return (((nowMs % period) + period) % period) / period;
}

/** Custom text's lines (blank lines kept, at most MAX_LINES). */
export function textLines(title: string): string[] {
  return title.split('\n').slice(0, MAX_LINES);
}

/** Average glyph width (when nothing can measure), and line height, in ems. */
const GLYPH_EM = 0.62;
const LINE_EM = 1.2;
/** Padding around custom text, in ems (room for a box or pill around it). */
const PAD_X_EM = 0.55;
const PAD_Y_EM = 0.3;
/** A little spare width, for an outline's stroke and rounding between measuring and drawing. */
const SLACK = 1.04;
/** What custom text is drawn in when no font is chosen (the page's own). */
const DEFAULT_STACK = 'system-ui, -apple-system, "Segoe UI", sans-serif';

type Measure = { font: string; measureText: (text: string) => { width: number } };
let measurer: Measure | null | undefined;
const measured = new Map<string, number>();

/** A canvas to measure text with (none outside a page, e.g. in tests). */
function canvas(): Measure | null {
  if (measurer !== undefined) return measurer;
  try {
    measurer =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(1, 1).getContext('2d')
        : typeof document !== 'undefined'
          ? document.createElement('canvas').getContext('2d')
          : null;
  } catch {
    measurer = null;
  }
  return measurer ?? null;
}

/**
 * A line's width in ems, in its own font and weight: measured where a page can (capitals in a
 * wide face take far more room than an average), estimated elsewhere.
 */
function lineEm(line: string, font: string, weight: number): number {
  const c = canvas();
  if (!c) return titleLength(line) * GLYPH_EM;
  const key = `${weight}|${font}|${line}`;
  const hit = measured.get(key);
  if (hit !== undefined) return hit;
  c.font = `${weight} 100px ${fontFamily(font) ?? DEFAULT_STACK}`;
  const em = c.measureText(line).width / 100;
  if (measured.size > 500) measured.clear();
  measured.set(key, em);
  return em;
}

/**
 * The shape of a text item's box (height / width). Templates have their own; custom text
 * follows its words in its font and weight, so the box fits them whatever their length, case
 * and number of lines.
 */
export function textAspect(item: {
  template: TextTemplateId;
  title: string;
  font?: string;
  weight?: TextWeight;
}): number {
  if (item.template !== 'custom') return TEMPLATES[item.template].aspect;
  const lines = textLines(item.title);
  const weight = WEIGHT_VALUE[item.weight ?? 'bold'];
  const widest = Math.max(1.2, ...lines.map((l) => lineEm(l, item.font ?? '', weight))) * SLACK;
  const a = (lines.length * LINE_EM + 2 * PAD_Y_EM) / (widest + 2 * PAD_X_EM);
  return Math.min(4, Math.max(0.02, a));
}

/** Custom text's font size and padding, as fractions of its box's height. */
export function customMetrics(lines: number): { fontPct: number; padX: string; padY: string } {
  const em = 100 / (lines * LINE_EM + 2 * PAD_Y_EM);
  return { fontPct: em, padX: `${PAD_X_EM}em`, padY: `${PAD_Y_EM}em` };
}
