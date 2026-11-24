import { describe, expect, it } from 'vitest';
import { UploadGuard } from './uploadGuard';

/** Feed one reading a second from `from` for `seconds`, at this delay; the actions taken. */
function feed(g: UploadGuard, delayMs: number, from: number, seconds: number) {
  const out = [];
  for (let s = 0; s < seconds; s++) {
    const a = g.next(delayMs, from + s * 1000);
    if (a) out.push(a);
  }
  return out;
}

describe('UploadGuard', () => {
  it('leaves a stream that keeps up alone, and lets a short blip pass', () => {
    const g = new UploadGuard(6000);
    expect(feed(g, 200, 0, 60)).toEqual([]);
    expect(feed(g, 2500, 60_000, 4)).toEqual([]);
    expect(feed(g, 100, 64_000, 10)).toEqual([]);
    expect(g.current).toBe(6000);
  });

  it('behind for a while: restarts lower, then waits before the next step', () => {
    const g = new UploadGuard(6000);
    const first = feed(g, 3000, 0, 10);
    expect(first).toEqual([{ kind: 'lower', kbps: 4200 }]);
    // Still behind right after: no second restart within the gap.
    expect(feed(g, 3000, 10_000, 15)).toEqual([]);
    expect(feed(g, 3000, 31_000, 10)).toEqual([{ kind: 'lower', kbps: 2940 }]);
  });

  it('at the floor it only throws the backlog away, and says so', () => {
    const g = new UploadGuard(6000);
    let t = 0;
    const kinds: string[] = [];
    for (let i = 0; i < 6; i++) {
      for (const a of feed(g, 4000, t, 40))
        kinds.push(a.kind === 'lower' ? String(a.kbps) : a.kind);
      t += 40_000;
    }
    expect(kinds.slice(0, 4)).toEqual(['4200', '2940', '2100', 'catchUp']);
    expect(kinds.slice(3).every((k) => k === 'catchUp')).toBe(true);
    expect(g.atFloor).toBe(true);
    expect(g.floor).toBe(2100);
  });

  it('a restart for another reason resets the watch', () => {
    const g = new UploadGuard(6000);
    feed(g, 3000, 0, 5);
    g.restarted(5000);
    expect(feed(g, 3000, 5000, 20)).toEqual([]);
  });
});
