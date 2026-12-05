import { describe, expect, it } from 'vitest';
import { FLV_HEADER } from './flv';
import { FlvFeed } from './flvFeed';

const cfg = new Uint8Array([1, 0x64, 0, 0x1f, 0xff, 0xe1, 0, 0]);
const chunk = (ms: number, key = false, config: Uint8Array | null = null) => ({
  data: new Uint8Array(100),
  key,
  ms,
  config,
});

describe('FlvFeed', () => {
  it('waits for a keyframe with its configuration, then opens the stream at its time', () => {
    const f = new FlvFeed();
    expect(f.push(chunk(0), 0).write).toBeNull();
    // A keyframe without the configuration record can't open it either.
    expect(f.push(chunk(33, true), 0).write).toBeNull();
    const step = f.push(chunk(66, true, cfg), 0);
    expect(step.first).toBe(true);
    expect(step.write?.subarray(0, FLV_HEADER.length)).toEqual(FLV_HEADER);
    const next = f.push(chunk(100), 0);
    expect(next.first).toBe(false);
    // The second frame's FLV timestamp counts from the first one (100 − 66 = 34 ms).
    expect(next.write?.[4]).toBe(0);
    expect(next.write?.[6]).toBe(34);
    expect(f.frames).toBe(2);
  });

  it('skips to the next keyframe once more than a second is waiting, and asks for one', () => {
    const f = new FlvFeed();
    f.push(chunk(0, true, cfg), 0);
    for (let ms = 33; ms <= 1300; ms += 33) f.push(chunk(ms), 1e9); // nothing taken
    expect(f.skips).toBe(1);
    // Still waiting: frames go nowhere and no keyframe is asked yet.
    expect(f.push(chunk(1400), 1_000_000)).toEqual({ write: null, askKey: false, first: false });
    // ffmpeg took everything: ask for a keyframe once, then resume on it.
    expect(f.push(chunk(1433), 0).askKey).toBe(true);
    expect(f.push(chunk(1466), 0).askKey).toBe(false);
    const resumed = f.push(chunk(1500, true, cfg), 0);
    // Same stream (no new header), at its real time.
    expect(resumed.write?.subarray(0, 3).toString()).not.toBe('FLV');
    expect(resumed.write).not.toBeNull();
  });

  it('starts over after a reset (a new ffmpeg gets a new header)', () => {
    const f = new FlvFeed();
    f.push(chunk(0, true, cfg), 0);
    f.reset();
    expect(f.push(chunk(500), 0).write).toBeNull();
    const step = f.push(chunk(533, true, cfg), 0);
    expect(step.first).toBe(true);
    expect(step.write?.subarray(0, 3).toString()).toBe('FLV');
  });

  it('gives the stream the new configuration when the encoder changes it, and only then', () => {
    const f = new FlvFeed();
    f.push(chunk(0, true, cfg), 0);
    const same = f.push(chunk(2000, true, cfg), 0).write;
    expect(same?.[0]).toBe(9);
    expect(same?.[11]).toBe(0x17);
    expect(same?.[12]).toBe(1); // a frame, no sequence header before it
    const other = new Uint8Array([1, 0x64, 0, 0x28, 0xff, 0xe1, 0, 0]);
    const changed = f.push(chunk(4000, true, other), 0).write;
    expect(changed?.[12]).toBe(0); // a sequence header first…
    expect(changed?.readUIntBE(4, 3)).toBe(4000); // …at that frame's time
  });
});
