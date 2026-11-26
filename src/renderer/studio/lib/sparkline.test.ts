import { describe, expect, it } from 'vitest';
import { sparkPath } from './sparkline';

describe('sparkline', () => {
  it('draws nothing without values', () => {
    expect(sparkPath([], 100, 20, 10)).toBe('');
  });

  it('puts the newest value at the right edge, scaled to the top', () => {
    expect(sparkPath([0, 50, 100], 100, 20, 3, 100)).toBe('M0.0 20.0 L50.0 10.0 L100.0 0.0');
  });

  it('starts part-way across with fewer samples than slots', () => {
    expect(sparkPath([10, 10], 100, 20, 5, 20)).toBe('M75.0 10.0 L100.0 10.0');
  });

  it('keeps values inside the box', () => {
    expect(sparkPath([-5, 500], 10, 10, 2, 100)).toBe('M0.0 10.0 L10.0 0.0');
    // Quiet graphs aren't stretched: the top is at least 1.
    expect(sparkPath([0.2], 10, 10, 1)).toBe('M10.0 8.0');
  });
});
