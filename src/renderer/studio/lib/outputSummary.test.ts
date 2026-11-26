import { describe, expect, it } from 'vitest';
import { StreamSettingsSchema } from '../../../engine/types';
import { outputSummary } from './outputSummary';

const base = StreamSettingsSchema.parse({});

describe('output summary', () => {
  it('Auto leaves size to the computer', () => {
    expect(outputSummary(base)).toEqual({
      size: 'Auto',
      fps: '',
      encoder: 'GPU · auto',
      audio: '',
    });
  });

  it('a performance mode shows its profile', () => {
    expect(outputSummary({ ...base, performance: 'balanced' })).toMatchObject({
      size: '1280×720',
      fps: '30 fps',
      audio: '160 kb/s',
    });
  });

  it('advanced shows the values and encoder as set', () => {
    const s = outputSummary({
      ...base,
      outputMode: 'advanced',
      quality: { height: 1080, fps: 60, videoKbps: 9000, audioKbps: 192, encoder: 'libx264' },
    });
    expect(s).toEqual({ size: '1920×1080', fps: '60 fps', encoder: 'x264', audio: '192 kb/s' });
  });
});
