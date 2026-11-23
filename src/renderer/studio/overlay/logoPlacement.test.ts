import { describe, expect, it } from 'vitest';
import { dropLogo, logoBox, STAGE_ASPECT, type LogoPlacement } from './logoPlacement';

const base: LogoPlacement = { anchor: 'top-right', x: 0, y: 0, size: 0.1, margin: 0.02 };

describe('logo placement', () => {
  it('pins a square logo in the top-right corner, margin from the edges', () => {
    const b = logoBox(base, 1);
    expect(b.w).toBeCloseTo(0.1);
    expect(b.h).toBeCloseTo(0.1 * STAGE_ASPECT);
    expect(b.x).toBeCloseTo(1 - 0.1 - 0.02);
    expect(b.y).toBeCloseTo(0.02 * STAGE_ASPECT);
  });

  it('centres and bottom-aligns', () => {
    const c = logoBox({ ...base, anchor: 'center' }, 0.5);
    expect(c.x + c.w / 2).toBeCloseTo(0.5);
    expect(c.y + c.h / 2).toBeCloseTo(0.5);
    const bl = logoBox({ ...base, anchor: 'bottom-left' }, 0.5);
    expect(bl.x).toBeCloseTo(0.02);
    expect(bl.y + bl.h).toBeCloseTo(1 - 0.02 * STAGE_ASPECT);
  });

  it('keeps a freely placed logo inside the picture', () => {
    const b = logoBox({ ...base, anchor: null, x: 0.97, y: -0.2 }, 1);
    expect(b.x).toBeCloseTo(0.9);
    expect(b.y).toBe(0);
  });

  it('snaps to an anchor when dropped near one', () => {
    const near = logoBox({ ...base, anchor: 'bottom-left' }, 1);
    const p = dropLogo({ ...base, anchor: null }, 1, near.x + 0.01, near.y - 0.01);
    expect(p.anchor).toBe('bottom-left');
  });

  it('stays free when dropped away from anchors', () => {
    const p = dropLogo(base, 1, 0.3, 0.3);
    expect(p.anchor).toBeNull();
    expect(p.x).toBeCloseTo(0.3);
    expect(p.y).toBeCloseTo(0.3);
  });
});
