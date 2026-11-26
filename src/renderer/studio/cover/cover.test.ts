import { describe, expect, it } from 'vitest';
import {
  countdownText,
  coverUses,
  coverWithoutMedia,
  CoverSettingsSchema,
  DEFAULT_COVER,
  fadeLevel,
  micsToMute,
} from './cover';

describe('cover', () => {
  it('the defaults are valid settings', () => {
    expect(CoverSettingsSchema.parse(DEFAULT_COVER)).toEqual(DEFAULT_COVER);
    expect(CoverSettingsSchema.safeParse({ ...DEFAULT_COVER, countdown: 7 }).success).toBe(false);
  });

  it('counts down in minutes and seconds, and stops at zero', () => {
    expect(countdownText(300_000, 0)).toBe('5:00');
    expect(countdownText(300_000, 54_500)).toBe('4:06');
    expect(countdownText(1000, 5000)).toBe('0:00');
  });

  it('fades smoothly between levels, ending exactly on the target', () => {
    expect(fadeLevel(0, 0.5, 0, 800)).toBe(0);
    expect(fadeLevel(0, 0.5, 400, 800)).toBeCloseTo(0.25);
    expect(fadeLevel(0, 0.5, 800, 800)).toBe(0.5);
    expect(fadeLevel(0.5, 0, 200, 800)).toBeGreaterThan(0.4);
    expect(fadeLevel(0.5, 0, 0, 0)).toBe(0);
  });

  it('mutes only microphones that are on', () => {
    expect(
      micsToMute([
        { id: 'a', kind: 'mic', muted: false },
        { id: 'b', kind: 'mic', muted: true },
        { id: 'c', kind: 'desktop', muted: false },
      ]),
    ).toEqual(['a']);
  });

  it('forgets a file that left Media, and only that one', () => {
    const c = { ...DEFAULT_COVER, musicId: 'm1', image: { kind: 'media', mediaId: 'p1' } as const };
    expect(coverWithoutMedia(c, 'm1')).toEqual({ musicId: null });
    expect(coverWithoutMedia(c, 'p1')).toEqual({ image: DEFAULT_COVER.image });
    expect(coverUses(c, 'x')).toBe(false);
  });
});
