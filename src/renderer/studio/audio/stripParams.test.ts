import { describe, expect, it } from 'vitest';
import { newChannel, type Channel } from './mixerModel';
import { HPF_OFF_HZ } from './eqFilters';
import { GATE_OFF, anySolo, stripParams } from './stripParams';

const mic = (patch: Partial<Channel> = {}): Channel => ({
  ...newChannel('mic', 'Microphone', 'mic'),
  ...patch,
});

describe('stripParams', () => {
  it('a voice channel: low cut, EQ, compressor with make-up', () => {
    const p = stripParams(mic(), false);
    expect(p.hpf[0]).toMatchObject({ type: 'highpass', hz: 80 });
    expect(p.bands[5]).toMatchObject({ type: 'highshelf', hz: 8000, db: 2 });
    expect(p.comp).toMatchObject({ thresholdDb: -18, ratio: 3, attackSec: 0.005 });
    expect(p.makeup).toBeCloseTo(10 ** (2 / 20));
    expect(p.gateDb).toBe(GATE_OFF);
  });

  it('sections that are off leave the sound alone', () => {
    const ch = mic();
    const p = stripParams(
      { ...ch, eq: { ...ch.eq, on: false }, comp: { ...ch.comp, on: false } },
      false,
    );
    expect(p.bands.map((b) => b.db)).toEqual([0, 0, 0, 0, 0, 0]);
    // The low cut isn't part of the EQ's bypass (it keeps rumble off).
    expect(p.hpf[0]?.hz).toBe(80);
    expect(stripParams({ ...ch, eq: { ...ch.eq, lowCut: false } }, false).hpf[0]?.hz).toBe(
      HPF_OFF_HZ,
    );
    expect(p.comp.ratio).toBe(1);
    expect(p.makeup).toBe(1);
  });

  it('the gate and the compressor’s release (WebAudio caps it at 1 s)', () => {
    const ch = mic();
    const p = stripParams(
      { ...ch, gate: { on: true, thresholdDb: -45 }, comp: { ...ch.comp, releaseMs: 2000 } },
      false,
    );
    expect(p.gateDb).toBe(-45);
    expect(p.comp.releaseSec).toBe(1);
  });

  it('mute and a fader all the way down are silence; trim and delay carry over', () => {
    expect(stripParams(mic({ muted: true }), false).fader).toBe(0);
    expect(stripParams(mic({ volumeDb: null }), false).fader).toBe(0);
    const p = stripParams(mic({ trimDb: 6, delayMs: 120 }), false);
    expect(p.trim).toBeCloseTo(1.995, 2);
    expect(p.delaySec).toBe(0.12);
  });

  it('buses: the stream follows M; headphones follow A, and solo narrows only the headphones', () => {
    const ch = mic();
    expect(
      stripParams({ ...ch, buses: { master: false, a: true, b: false } }, false),
    ).toMatchObject({ toMaster: 0, toMonitor: 1 });
    expect(stripParams(ch, true)).toMatchObject({ toMaster: 1, toMonitor: 0 });
    expect(stripParams({ ...ch, solo: true }, true)).toMatchObject({ toMaster: 1, toMonitor: 1 });
    expect(anySolo([ch, { ...ch, solo: true }])).toBe(true);
  });

  it('desktop audio never goes to the headphones (it would feed back)', () => {
    const desk = newChannel('desktop', 'Desktop audio', 'desktop');
    expect(stripParams(desk, false)).toMatchObject({ toMaster: 1, toMonitor: 0 });
  });
});
