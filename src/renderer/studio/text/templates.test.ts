import { describe, expect, it } from 'vitest';
import {
  MAX_LINES,
  marqueeProgress,
  marqueeSeconds,
  TEMPLATES,
  TEXT_TEMPLATES,
  textAspect,
  textLines,
} from './templates';
import { motionAnimation, TEXT_MOTIONS } from './motion';

describe('text templates', () => {
  it('each template has a box and words to start with', () => {
    for (const id of TEXT_TEMPLATES) {
      const t = TEMPLATES[id];
      expect(t.aspect).toBeGreaterThan(0);
      expect(t.defaults.title.length).toBeGreaterThan(0);
      expect(t.placement.size).toBeLessThanOrEqual(1);
    }
  });

  it('scrolls longer text for longer, faster at higher speed', () => {
    const short = marqueeSeconds('Hello there everyone', 1);
    const long = marqueeSeconds('Hello there everyone, thanks for joining the stream tonight', 1);
    expect(long).toBeGreaterThan(short);
    expect(marqueeSeconds('Hello there everyone', 2)).toBeCloseTo(short / 2, 0);
  });

  it('keeps speed within sane limits', () => {
    expect(marqueeSeconds('Hi', 100)).toBe(marqueeSeconds('Hi', 4));
    expect(marqueeSeconds('Hi', 0)).toBe(marqueeSeconds('Hi', 0.25));
  });

  it('gives custom text a box that hugs its words', () => {
    const one = textAspect({ template: 'custom', title: 'Hello' });
    const longer = textAspect({ template: 'custom', title: 'Hello and welcome, everyone' });
    const two = textAspect({ template: 'custom', title: 'Hello\nthere' });
    // Longer words: wider (flatter) box; a second line: taller.
    expect(longer).toBeLessThan(one);
    expect(two).toBeGreaterThan(one);
    // Templates keep their own shape.
    expect(textAspect({ template: 'ticker', title: 'x'.repeat(200) })).toBe(
      TEMPLATES.ticker.aspect,
    );
  });

  it('keeps custom text to a few lines', () => {
    expect(textLines('a\nb\nc\nd\ne\nf\ng\nh')).toHaveLength(MAX_LINES);
    expect(textLines('')).toEqual(['']);
  });

  it('plays each motion forwards to enter and backwards to leave', () => {
    expect(motionAnimation('none', 'in')).toBeUndefined();
    for (const m of TEXT_MOTIONS.filter((x) => x !== 'none')) {
      expect(motionAnimation(m, 'in')).toContain(`tx-${m} `);
      expect(motionAnimation(m, 'out')).toContain('reverse');
    }
  });

  it('scrolls by the wall clock: one pass per period, the same place in every window', () => {
    expect(marqueeProgress(0, 10)).toBe(0);
    expect(marqueeProgress(2500, 10)).toBeCloseTo(0.25);
    expect(marqueeProgress(12_500, 10)).toBeCloseTo(0.25); // the next pass, same place
    expect(marqueeProgress(1_733_400_000_000, 16.6)).toBeLessThan(1);
  });
});
