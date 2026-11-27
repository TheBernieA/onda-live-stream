import { describe, expect, it } from 'vitest';
import { WHOLE } from './framing';
import { sameView, viewTransform } from './view';

describe('a follow view on screen', () => {
  it('shows the whole picture untouched', () => {
    expect(viewTransform(undefined, false)).toBeUndefined();
    expect(viewTransform(WHOLE, true)).toBeUndefined();
  });

  it('moves the view’s middle to the box’s middle, then zooms', () => {
    expect(viewTransform({ x: 0.3, y: 0.4, zoom: 2 }, false)).toBe('scale(2) translate(20%, 10%)');
  });

  it('flips x for a mirrored camera', () => {
    expect(viewTransform({ x: 0.3, y: 0.4, zoom: 2 }, true)).toBe('scale(2) translate(-20%, 10%)');
  });

  it('ignores changes too small to see', () => {
    expect(sameView({ x: 0.5, y: 0.5, zoom: 1.5 }, { x: 0.5001, y: 0.5, zoom: 1.5 })).toBe(true);
    expect(sameView({ x: 0.5, y: 0.5, zoom: 1.5 }, { x: 0.51, y: 0.5, zoom: 1.5 })).toBe(false);
    expect(sameView(undefined, undefined)).toBe(true);
  });
});
