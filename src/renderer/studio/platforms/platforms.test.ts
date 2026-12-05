import { describe, expect, it } from 'vitest';
import { tightestLimit, titleFits, titleLength } from './platforms';

describe('live title', () => {
  it('counts characters as people see them', () => {
    expect(titleLength('  Late night build 🔥  ')).toBe(18);
    expect(titleLength('👨‍👩‍👧 🇬🇭')).toBe(3);
  });

  it('checks each titled platform once and skips custom servers', () => {
    const fits = titleFits('Hello', ['youtube', 'twitch', 'youtube', 'custom', 'srt']);
    expect(fits.map((f) => f.platform)).toEqual(['youtube', 'twitch']);
    expect(fits.every((f) => !f.over)).toBe(true);
  });

  it('flags a title too long for a platform', () => {
    const long = 'x'.repeat(120);
    const fits = titleFits(long, ['youtube', 'twitch', 'facebook']);
    expect(fits.find((f) => f.platform === 'youtube')?.over).toBe(true);
    expect(fits.find((f) => f.platform === 'twitch')?.over).toBe(false);
    expect(fits.find((f) => f.platform === 'facebook')).toMatchObject({ limit: 254, over: false });
  });

  it('finds the tightest limit', () => {
    expect(tightestLimit(['twitch', 'youtube'])).toBe(100);
    expect(tightestLimit(['facebook', 'custom'])).toBe(254);
    expect(tightestLimit(['custom'])).toBeUndefined();
  });
});
