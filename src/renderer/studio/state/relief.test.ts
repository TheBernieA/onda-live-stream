import { describe, expect, it } from 'vitest';
import type { StreamStatus } from '../contract';
import { previewPaused, reliefAfter, type Relief } from './relief';

const status = (o: Partial<StreamStatus>): StreamStatus =>
  ({ state: 'live', advice: null, easeOff: false, ...o }) as StreamStatus;
const off: Relief = { active: false, showPreview: false };

describe('easing off while the computer can’t keep up', () => {
  it('follows main: on while it says so, back to normal after', () => {
    const on = reliefAfter(off, status({ easeOff: true }));
    expect(on).toEqual({ active: true, showPreview: false });
    expect(previewPaused(on)).toBe(true);
    expect(reliefAfter(on, status({ easeOff: true }))).toBe(on);
    expect(reliefAfter(on, status({ easeOff: false }))).toEqual(off);
    expect(reliefAfter(on, status({ state: 'idle', easeOff: true }))).toEqual(off);
  });

  it('the creator can have the preview back; it pauses again next time', () => {
    const shown = { active: true, showPreview: true };
    expect(previewPaused(shown)).toBe(false);
    expect(reliefAfter(shown, status({ easeOff: false }))).toEqual(off);
    expect(reliefAfter(off, null)).toBe(off);
  });
});
