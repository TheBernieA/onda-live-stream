import { describe, expect, it } from 'vitest';
import { cued } from './playback';

describe('cue', () => {
  const p = { playing: true, position: 0, at: 0 };

  it("hears Preview's copy only while the bar controls it and Live doesn't play it", () => {
    expect(cued({ focused: 'a', out: {} }, 'a')).toBe(true);
    expect(cued({ focused: 'b', out: {} }, 'a')).toBe(false);
    expect(cued({ focused: 'a', out: { a: p } }, 'a')).toBe(false);
  });
});
