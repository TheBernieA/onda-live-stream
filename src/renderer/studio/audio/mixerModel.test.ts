import { describe, expect, it } from 'vitest';
import {
  ChannelSchema,
  MasterSchema,
  newChannel,
  setSlotDevice,
  slotDevice,
  startingProcessing,
} from './mixerModel';

const start = [
  newChannel('mic', 'Microphone', 'mic'),
  newChannel('desktop', 'Desktop audio', 'desktop'),
];

describe('mic/aux slots', () => {
  it('reads each slot’s device, null when disabled', () => {
    expect(slotDevice(start, 0)).toBe('default');
    expect(slotDevice(start, 1)).toBeNull();
  });

  it('enabling a slot adds its channel after the slots before it', () => {
    const a = setSlotDevice(start, 2, 'usb-mic');
    expect(a.map((c) => c.id)).toEqual(['mic', 'mic-3', 'desktop']);
    const b = setSlotDevice(a, 1, 'interface');
    expect(b.map((c) => c.id)).toEqual(['mic', 'mic-2', 'mic-3', 'desktop']);
    expect(b[1]).toMatchObject({ name: 'Mic/Aux 2', kind: 'mic', deviceId: 'interface' });
  });

  it('changing a device keeps the channel’s mixer settings', () => {
    const tuned = start.map((c) => (c.id === 'mic' ? { ...c, volumeDb: -6, muted: true } : c));
    const next = setSlotDevice(tuned, 0, 'usb-mic');
    expect(next[0]).toMatchObject({ deviceId: 'usb-mic', volumeDb: -6, muted: true });
  });

  it('disabling a slot removes its channel, and slot 1 can go first', () => {
    expect(setSlotDevice(start, 0, null).map((c) => c.id)).toEqual(['desktop']);
    expect(setSlotDevice(setSlotDevice(start, 0, null), 1, 'x').map((c) => c.id)).toEqual([
      'mic-2',
      'desktop',
    ]);
  });

  it('channels saved before devices existed use the default device', () => {
    const old: Record<string, unknown> = { ...newChannel('mic', 'Microphone', 'mic') };
    delete old.deviceId;
    expect(ChannelSchema.parse(old).deviceId).toBe('default');
  });
});

describe('locking', () => {
  it('channels and the master saved before locks existed load unlocked', () => {
    const oldChannel: Record<string, unknown> = { ...newChannel('mic', 'Microphone', 'mic') };
    delete oldChannel.locked;
    expect(ChannelSchema.parse(oldChannel).locked).toBe(false);
    expect(
      MasterSchema.parse({ volumeDb: 0, muted: false, limiter: { on: true, ceilingDb: -1 } })
        .locked,
    ).toBe(false);
  });
});

describe('the EQ', () => {
  it('a mix saved with the old 3-band EQ loads into the same sound', () => {
    const old = { ...newChannel('mic', 'Microphone', 'mic') } as Record<string, unknown>;
    old.eq = { on: true, lowCut: true, low: -3, mid: 2, high: 4 };
    const ch = ChannelSchema.parse(old);
    expect(ch.eq.lowCut).toBe(true);
    expect(ch.eq.lowCutHz).toBe(80);
    expect(ch.eq.bands[0]).toMatchObject({ type: 'lowShelf', hz: 120, db: -3 });
    expect(ch.eq.bands[2]).toMatchObject({ type: 'bell', hz: 1000, db: 2, q: 0.9 });
    expect(ch.eq.bands[5]).toMatchObject({ type: 'highShelf', hz: 8000, db: 4 });
    expect(ch.eq.highCut).toBe(false);
    // The old low cut only worked with the EQ on: an EQ that was off keeps it off.
    old.eq = { on: false, lowCut: true, low: 0, mid: 0, high: 0 };
    expect(ChannelSchema.parse(old).eq.lowCut).toBe(false);
  });

  it('a new voice channel: rumble off and a little air, like before', () => {
    const eq = newChannel('mic', 'Microphone', 'mic').eq;
    expect(eq).toMatchObject({ on: true, lowCut: true, lowCutHz: 80 });
    expect(eq.bands[5]?.db).toBe(2);
    expect(newChannel('desktop', 'Desktop audio', 'desktop').eq.lowCut).toBe(false);
  });
});

describe('reset', () => {
  it('goes back to how a new channel of its kind starts', () => {
    const voice = startingProcessing('mic');
    expect(voice.eq.lowCut).toBe(true);
    expect(voice.eq.bands.map((b) => b.db)).toEqual([0, 0, 0, 0, 0, 2]);
    expect(voice.comp.on).toBe(true);
    const media = startingProcessing('media');
    expect(media.eq.lowCut).toBe(false);
    expect(media.eq.bands.every((b) => b.db === 0)).toBe(true);
    expect(media.comp.on).toBe(false);
  });
});
