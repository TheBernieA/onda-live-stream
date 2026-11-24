import { describe, expect, it } from 'vitest';
import type { StreamStatus } from '../contract';
import { previewPaused, reliefAfter, type Relief } from './relief';

const status = (o: Partial<StreamStatus>): StreamStatus =>
  ({ state: 'live', advice: null, ...o }) as StreamStatus;
const off: Relief = { active: false, showPreview: false };

describe('easing off while the computer can’t keep up', () => {
  it('starts at the first warning and lasts until the session ends', () => {
    const on = reliefAfter(off, status({ advice: 'computer' }));
    expect(on).toEqual({ active: true, showPreview: false });
    expect(previewPaused(on)).toBe(true);
    // Keeping up again (advice cleared) doesn't flip the preview back and forth.
    expect(reliefAfter(on, status({ advice: null }))).toBe(on);
    expect(reliefAfter(on, status({ state: 'idle' }))).toEqual(off);
  });

  it('the creator can have the preview back; an upload problem isn’t a reason', () => {
    expect(previewPaused({ active: true, showPreview: true })).toBe(false);
    expect(reliefAfter(off, status({ advice: 'upload' }))).toBe(off);
    expect(reliefAfter(off, null)).toBe(off);
  });
});
