import { describe, expect, it } from 'vitest';
import { aheadBy, catchUpRate, offBy } from './useFollowPlayback';
import { clock, hasEnded, pause, positionAt, resume, seek, startedAt } from './playback';

describe('playback', () => {
  const p = startedAt(1000);

  it('moves on in real time while playing, and stands still when paused', () => {
    expect(positionAt(p, 6000, 60, false)).toBe(5);
    const paused = pause(p, 6000, 60, false);
    expect(paused).toEqual({ playing: false, position: 5, at: 6000 });
    expect(positionAt(paused, 60_000, 60, false)).toBe(5);
  });

  it('wraps a loop, stops a non-loop at its end', () => {
    expect(positionAt(p, 1000 + 75_000, 60, true)).toBe(15);
    expect(positionAt(p, 1000 + 75_000, 60, false)).toBe(60);
    expect(hasEnded(p, 1000 + 75_000, 60, false)).toBe(true);
    expect(hasEnded(p, 1000 + 75_000, 60, true)).toBe(false);
  });

  it('counts on without a known length', () => {
    expect(positionAt(p, 11_000, null, false)).toBe(10);
  });

  it('resumes where it paused, or from the start after the end', () => {
    const paused = pause(p, 11_000, 60, false);
    expect(resume(paused, 20_000, 60, false)).toEqual({ playing: true, position: 10, at: 20_000 });
    expect(resume(p, 1000 + 90_000, 60, false)).toMatchObject({ playing: true, position: 0 });
  });

  it('seeks within the media, keeping play or pause', () => {
    expect(seek(p, 30, 5000, 60)).toEqual({ playing: true, position: 30, at: 5000 });
    expect(seek(pause(p, 2000, 60, false), 90, 5000, 60)).toMatchObject({
      playing: false,
      position: 60,
    });
    expect(seek(p, -4, 5000, null).position).toBe(0);
  });

  it('reads like a clock', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(65.9)).toBe('1:05');
    expect(clock(3723)).toBe('1:02:03');
  });

  it('measures drift round a loop', () => {
    expect(offBy(39.9, 0.1, 40)).toBeCloseTo(0.2);
    expect(offBy(39.9, 0.1, null)).toBeCloseTo(39.8);
    expect(offBy(10, 12, 40)).toBe(2);
  });

  it('knows which way a player is off, round a loop the short way', () => {
    expect(aheadBy(39.9, 0.1, 40)).toBeCloseTo(0.2);
    expect(aheadBy(0.1, 39.9, 40)).toBeCloseTo(-0.2);
    expect(aheadBy(10, 9, null)).toBe(-1);
  });

  it('eases small drift away with the speed, gently and within bounds', () => {
    expect(catchUpRate(0.01)).toBe(1);
    expect(catchUpRate(0.3)).toBeCloseTo(1.03);
    expect(catchUpRate(-0.3)).toBeCloseTo(0.97);
    expect(catchUpRate(1.4)).toBe(1.05);
    expect(catchUpRate(-1.4)).toBe(0.95);
  });
});
