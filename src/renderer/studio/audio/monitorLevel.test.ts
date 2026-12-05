import { describe, expect, it } from 'vitest';
import { newChannel } from './mixerModel';
import { mediaMonitorGain } from './monitorLevel';

const master = { volumeDb: 0, muted: false, locked: false, limiter: { on: true, ceilingDb: -1 } };
const media = (volumeDb: number | null, muted = false) => ({
  ...newChannel('media', 'Media', 'media'),
  volumeDb,
  muted,
});

describe('media in the studio follows the mixer', () => {
  it('takes the Media fader and Master together', () => {
    expect(mediaMonitorGain([media(0)], master)).toBe(1);
    expect(mediaMonitorGain([media(-6)], master)).toBeCloseTo(0.501, 2);
    expect(mediaMonitorGain([media(-6)], { ...master, volumeDb: -6 })).toBeCloseTo(0.251, 2);
  });

  it('is silent when Media or Master is muted or all the way down, never above full', () => {
    expect(mediaMonitorGain([media(0, true)], master)).toBe(0);
    expect(mediaMonitorGain([media(0)], { ...master, muted: true })).toBe(0);
    expect(mediaMonitorGain([media(null)], master)).toBe(0); // −∞
    expect(mediaMonitorGain([media(6)], master)).toBe(1);
  });
});
