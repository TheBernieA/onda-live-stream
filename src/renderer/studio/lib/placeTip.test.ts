import { describe, expect, it } from 'vitest';
import { placeTip } from './placeTip';

const view = { width: 1000, height: 800 };
const tip = { width: 100, height: 24 };
const button = { left: 450, top: 400, width: 40, height: 20 };

describe('tooltip placement', () => {
  it('centres under the target by default', () => {
    expect(placeTip(button, tip, 'bottom', view)).toEqual({ left: 420, top: 428, side: 'bottom' });
  });

  it('goes above when asked, or when there is no room below', () => {
    expect(placeTip(button, tip, 'top', view)).toEqual({ left: 420, top: 368, side: 'top' });
    expect(placeTip({ ...button, top: 770 }, tip, 'bottom', view).side).toBe('top');
  });

  it('goes below when there is no room above', () => {
    expect(placeTip({ ...button, top: 4 }, tip, 'top', view).side).toBe('bottom');
  });

  it('sits to the right of rail buttons, centred on them', () => {
    expect(placeTip({ left: 8, top: 100, width: 40, height: 40 }, tip, 'right', view)).toEqual({
      left: 56,
      top: 108,
      side: 'right',
    });
  });

  it('never leaves the window', () => {
    const atEdge = placeTip({ left: 980, top: 400, width: 20, height: 20 }, tip, 'bottom', view);
    expect(atEdge.left).toBe(1000 - 100 - 8);
    expect(placeTip({ left: 0, top: 400, width: 10, height: 20 }, tip, 'bottom', view).left).toBe(
      8,
    );
  });
});
