import { describe, expect, it } from 'vitest';
import { BitrateController } from './bitrate';

/**
 * A link for the controller to drive, once a second: the encoder sends `use` × its set rate
 * (a still picture sends far under it), the upload carries `capacity(t)`, and what doesn't get
 * through waits (the delay). The delay reads 40 ms at best, as on a real stream.
 */
function simulate(
  c: BitrateController,
  seconds: number,
  capacity: (t: number) => number,
  use: (t: number) => number = () => 0.95,
): { rates: number[]; reconnects: number; maxDelay: number } {
  let waitingKb = 0;
  let reconnects = 0;
  let maxDelay = 0;
  const rates: number[] = [];
  for (let t = 0; t < seconds; t++) {
    const sent = c.current * use(t);
    waitingKb = Math.max(0, waitingKb + sent - capacity(t));
    const delayMs = 40 + (waitingKb / Math.max(sent, 1)) * 1000;
    maxDelay = Math.max(maxDelay, delayMs);
    const a = c.next({ delayMs, sentKbps: sent, at: t * 1000 });
    if (a?.kind === 'reconnect') {
      reconnects++;
      waitingKb = 0;
      c.reconnected(t * 1000);
    }
    rates.push(c.current);
  }
  return { rates, reconnects, maxDelay };
}

describe('adaptive bitrate', () => {
  it('stays put while the stream is live', () => {
    const c = new BitrateController(6000);
    for (let t = 0; t < 60_000; t += 1000)
      expect(c.next({ delayMs: 80, sentKbps: 5800, at: t })).toBeNull();
    expect(c.current).toBe(6000);
  });

  it('ignores one short spike', () => {
    const c = new BitrateController(3500);
    c.next({ delayMs: 50, sentKbps: 3400, at: 0 });
    expect(c.next({ delayMs: 1876, sentKbps: 700, at: 1000 })).toBeNull();
    expect(c.next({ delayMs: 900, sentKbps: 3300, at: 2000 })).toBeNull();
    expect(c.current).toBe(3500);
  });

  it('lowers from the rate it is set to, not from one low byte count', () => {
    // Measured: behind twice in a row while the feed held frames back and the reading said 700.
    const c = new BitrateController(3500);
    c.next({ delayMs: 1300, sentKbps: 2000, at: 0 });
    expect(c.next({ delayMs: 1500, sentKbps: 700, at: 1000 })).toEqual({
      kind: 'set',
      kbps: 2625,
      reason: 'congested',
    });
  });

  it('cuts deeper when the delay climbs fast, and again while still behind', () => {
    const c = new BitrateController(3500);
    c.next({ delayMs: 1100, sentKbps: 3400, at: 0 });
    expect(c.next({ delayMs: 1900, sentKbps: 3400, at: 1000 })).toMatchObject({ kbps: 2100 });
    // The change needs a moment to arrive before judging again.
    expect(c.next({ delayMs: 2300, sentKbps: 2000, at: 2000 })).toBeNull();
    expect(c.next({ delayMs: 2600, sentKbps: 2000, at: 5100 })).toMatchObject({ kbps: 1575 });
  });

  it('leaves a delay that is draining fast enough alone', () => {
    const c = new BitrateController(3500);
    c.next({ delayMs: 1300, sentKbps: 3000, at: 0 });
    c.next({ delayMs: 1500, sentKbps: 3000, at: 1000 }); // → 2625
    for (const [delayMs, at] of [
      [2000, 2000],
      [2900, 3000],
      [3600, 4000],
      [3300, 5000],
      [2700, 6000],
      [2200, 7000],
      [1700, 8000],
    ] as const)
      expect(c.next({ delayMs, sentKbps: 2600, at })?.kind).not.toBe('reconnect');
    expect(c.current).toBe(2625);
  });

  it('reconnects when the backlog keeps building after lowering', () => {
    const c = new BitrateController(3500);
    c.next({ delayMs: 1300, sentKbps: 3000, at: 0 });
    c.next({ delayMs: 1500, sentKbps: 3000, at: 1000 }); // → 2625
    c.next({ delayMs: 3200, sentKbps: 2600, at: 5100 }); // → lower again
    c.next({ delayMs: 3600, sentKbps: 2000, at: 6100 });
    c.next({ delayMs: 4000, sentKbps: 2000, at: 7100 });
    c.next({ delayMs: 4400, sentKbps: 2000, at: 8100 });
    expect(c.next({ delayMs: 4800, sentKbps: 2000, at: 9200 })).toEqual({ kind: 'reconnect' });
    c.reconnected(9200);
    // Not again straight away.
    expect(c.next({ delayMs: 6000, sentKbps: 1100, at: 10_200 })?.kind).not.toBe('reconnect');
  });

  it('does not reconnect before it has tried lowering', () => {
    const c = new BitrateController(6000);
    expect(c.next({ delayMs: 9000, sentKbps: 3000, at: 0 })?.kind).toBe('set');
  });

  it('never goes below its floor', () => {
    const c = new BitrateController(3000);
    for (let t = 0; t < 120_000; t += 5000) c.next({ delayMs: 2000 + t, sentKbps: 100, at: t });
    expect(c.current).toBe(500);
  });

  it('settles under a ~2.8 Mb/s upload instead of a sawtooth (the measured home stream)', () => {
    // 3500 target; the upload carries 2800 with a short dip to 900 every two minutes.
    const c = new BitrateController(3500);
    const capacity = (t: number) => (t % 120 < 2 && t > 30 ? 900 : 2800);
    const { rates, reconnects } = simulate(c, 1200, capacity);
    const later = rates.slice(300);
    expect(Math.min(...rates)).toBeGreaterThanOrEqual(1500); // the old rule went to 500
    expect(Math.max(...later)).toBeLessThanOrEqual(3150);
    expect(reconnects).toBe(0);
  });

  it('finds a slow upload quickly and keeps viewers close to live', () => {
    // A real stream: 1080p30 to YouTube over a ~1.1 Mb/s upload, 4500 target.
    const c = new BitrateController(4500);
    const { rates, maxDelay, reconnects } = simulate(c, 600, () => 1100);
    const after = rates.slice(60);
    expect(Math.max(...after)).toBeLessThanOrEqual(1400); // probes a little above, backs off
    expect(Math.min(...after)).toBeGreaterThan(800); // never parked at the floor (540)
    expect(maxDelay).toBeLessThan(6000);
    expect(reconnects).toBeLessThanOrEqual(1);
  });

  it('copes with a still picture that sends far under its rate', () => {
    const c = new BitrateController(3500);
    const { rates } = simulate(
      c,
      600,
      (t) => (t > 60 && t < 63 ? 300 : 2800),
      () => 0.25,
    );
    expect(Math.min(...rates)).toBeGreaterThanOrEqual(1500);
    expect(rates.at(-1)).toBe(3500);
  });

  it('climbs back to the target after a one-off dip once the ceiling has passed', () => {
    const c = new BitrateController(4000);
    const { rates } = simulate(c, 900, (t) => (t > 10 && t < 15 ? 1000 : 6000));
    expect(rates[30]).toBeLessThan(4000);
    expect(rates.at(-1)).toBe(4000);
  });

  it('does not say "upload too slow" after one dip', () => {
    const c = new BitrateController(3500);
    simulate(c, 200, (t) => (t > 10 && t < 14 ? 900 : 2800));
    for (let t = 0; t < 200; t++) expect(c.starved(t * 1000)).toBe(false);
  });

  it('says when the upload has held the bitrate well under the target for a while', () => {
    const c = new BitrateController(4500);
    simulate(c, 120, () => 900);
    expect(c.starved(120_000)).toBe(true);
    c.reset(4500);
    expect(c.starved(120_000)).toBe(false);
  });

  it('can start a new target lower, and climbs back from there once steady', () => {
    const c = new BitrateController(6000);
    c.reset(4000, 2500);
    expect(c.current).toBe(2500);
    let action = null;
    for (let t = 0; t <= 12_000 && !action; t += 1000)
      action = c.next({ delayMs: 100, sentKbps: 2500, at: t });
    expect(action).toEqual({ kind: 'set', kbps: 2875, reason: 'recovered' });
    c.reset(4000, 9000);
    expect(c.current).toBe(4000);
  });

  it('takes its floor from each new target', () => {
    const c = new BitrateController(3500);
    c.reset(9000);
    for (let t = 0; t < 200_000; t += 1000)
      c.next({ delayMs: 2000 + t / 10, sentKbps: 100, at: t });
    expect(c.current).toBe(1080);
  });
});
