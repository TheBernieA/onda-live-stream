import { describe, expect, it } from 'vitest';
import { dbToFader, faderToDb, formatDb, formatPan } from './levels';

describe('fader law', () => {
  it('bottom is silence, top is +10 dB', () => {
    expect(faderToDb(0)).toBe(-Infinity);
    expect(faderToDb(1)).toBeCloseTo(10);
    expect(dbToFader(-Infinity)).toBe(0);
    expect(dbToFader(-80)).toBe(0);
    expect(dbToFader(20)).toBe(1);
  });

  it('puts unity gain about three quarters up', () => {
    expect(dbToFader(0)).toBeGreaterThan(0.7);
    expect(dbToFader(0)).toBeLessThan(0.78);
  });

  it('round-trips', () => {
    for (const db of [-48, -24, -6, 0, 4.5, 10]) expect(faderToDb(dbToFader(db))).toBeCloseTo(db);
  });

  it('formats levels and pan', () => {
    expect(formatDb(-Infinity)).toBe('-∞');
    expect(formatDb(0)).toBe('0.0');
    expect(formatDb(3.46)).toBe('+3.5');
    expect(formatDb(-12)).toBe('-12.0');
    expect(formatPan(0)).toBe('C');
    expect(formatPan(-0.4)).toBe('L 40');
    expect(formatPan(1)).toBe('R 100');
  });
});
