import { describe, expect, it } from 'vitest';
import { pcmPeak, SILENT_MS, SoundWatch } from './soundWatch';

describe('stream sound watch', () => {
  it('says silent only after a while with nothing above room tone', () => {
    const w = new SoundWatch();
    w.start(0);
    expect(w.silent(SILENT_MS - 1)).toBe(false);
    w.hear(0.001, 1000); // below room tone: not sound
    expect(w.silent(SILENT_MS + 1)).toBe(true);
    w.hear(0.2, SILENT_MS + 2);
    expect(w.silent(SILENT_MS + 3)).toBe(false);
  });

  it('reports the loudest peak since last asked, in dBFS', () => {
    const w = new SoundWatch();
    w.start(0);
    w.hear(0.1, 1);
    w.hear(0.5, 2);
    expect(w.takePeakDb()).toBe(-6);
    expect(w.takePeakDb()).toBe(-Infinity);
  });
});

describe('the peak of a batch of sound', () => {
  it('finds the loudest sample in stereo float PCM, and none in silence', () => {
    const f = new Float32Array(64);
    f[16] = -0.25; // a left sample on a frame the stride reads
    f[41] = 0.5; // a right sample
    const bytes = new Uint8Array(f.buffer);
    expect(pcmPeak(bytes, 1)).toBe(0.5);
    expect(pcmPeak(new Uint8Array(512))).toBe(0);
    // An odd offset (Buffers share pools) still reads right.
    const shifted = new Uint8Array(bytes.byteLength + 1);
    shifted.set(bytes, 1);
    expect(pcmPeak(shifted.subarray(1), 1)).toBe(0.5);
  });
});
