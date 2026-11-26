import { describe, expect, it } from 'vitest';
import { channelProcessing, processingForChannel } from './channelProcessing';
import { newChannel, type Channel } from './mixerModel';

const mic = (): Channel => newChannel('mic', 'Microphone', 'mic');

describe('an Onda channel as shared processing', () => {
  it('goes out and comes back exactly', () => {
    const ch = mic();
    ch.eq.highCut = true;
    ch.eq.highCutHz = 12_000;
    ch.eq.highCutSlope = 24;
    ch.eq.bands[3] = { type: 'notch', on: true, hz: 60, db: 0, q: 8 };
    ch.gate = { on: true, thresholdDb: -45 };
    const { patch, notes } = processingForChannel(mic(), channelProcessing(ch));
    expect(notes).toEqual([]);
    expect(patch.eq?.highCut).toBe(true);
    expect(patch.eq?.highCutSlope).toBe(24);
    // The same bands, lowest first.
    expect(patch.eq?.bands.map((b) => b.type).sort()).toEqual(
      ch.eq.bands.map((b) => b.type).sort(),
    );
    expect(patch.eq?.bands.find((b) => b.type === 'notch')).toMatchObject({ hz: 60, q: 8 });
    expect(patch.gate).toEqual(ch.gate);
    expect(patch.comp).toEqual(ch.comp);
  });

  it('an EQ-only preset leaves the gate and compressor alone', () => {
    const { patch } = processingForChannel(mic(), channelProcessing(mic(), 'eq'));
    expect(patch.gate).toBeUndefined();
    expect(patch.comp).toBeUndefined();
  });

  it('more bands than a channel has: the ones that matter stay, and it says so', () => {
    const { patch, notes } = processingForChannel(mic(), {
      eqOn: true,
      filters: [100, 200, 400, 800, 1600, 3200, 6400].map((hz, i) => ({
        kind: 'bell' as const,
        on: true,
        hz,
        db: i + 1,
        q: 1,
      })),
    });
    expect(patch.eq?.bands.map((b) => b.hz)).toEqual([200, 400, 800, 1600, 3200, 6400]);
    expect(notes).toEqual([{ code: 'bandDropped', hz: 100, db: 1 }]);
  });
});
