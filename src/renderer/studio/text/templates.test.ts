import { describe, expect, it } from 'vitest';
import { marqueeSeconds, TEMPLATES, TEXT_TEMPLATES } from './templates';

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
});
