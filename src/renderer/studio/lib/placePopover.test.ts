import { describe, expect, it } from 'vitest';
import { placePopover } from './placePopover';

const view = { width: 1200, height: 800 };
const trigger = { left: 900, top: 100, width: 120, height: 30 };

describe('placePopover', () => {
  it('opens below, lined up with the trigger’s end', () => {
    const p = placePopover(
      trigger,
      { width: 320, height: 400 },
      { side: 'bottom', align: 'end' },
      view,
    );
    expect(p).toMatchObject({ side: 'bottom', top: 138, left: 700 });
  });

  it('stays inside the window', () => {
    const p = placePopover(
      { left: 1150, top: 100, width: 40, height: 30 },
      { width: 320, height: 200 },
      { side: 'bottom', align: 'start' },
      view,
    );
    expect(p.left + 320).toBeLessThanOrEqual(1192);
  });

  it('flips above when there is no room below', () => {
    const p = placePopover(
      { left: 100, top: 700, width: 100, height: 30 },
      { width: 300, height: 300 },
      { side: 'bottom', align: 'start' },
      view,
    );
    expect(p.side).toBe('top');
    expect(p.top).toBe(700 - 8 - 300);
  });

  it('caps its height when neither side has room', () => {
    const p = placePopover(
      trigger,
      { width: 300, height: 2000 },
      { side: 'bottom', align: 'start' },
      view,
    );
    expect(p.side).toBe('bottom');
    expect(p.maxHeight).toBe(800 - 8 - 138);
  });
});
