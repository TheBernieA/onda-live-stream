import { describe, expect, it } from 'vitest';
import { ChannelSchema, MasterSchema, newChannel, setSlotDevice, slotDevice } from './mixerModel';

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
