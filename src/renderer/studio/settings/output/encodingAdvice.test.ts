import { describe, expect, it } from 'vitest';
import { DEFAULT_ENCODING } from '../../../../engine/types';
import { encodingAdvice } from './encodingAdvice';

const e = (patch: Partial<typeof DEFAULT_ENCODING>) => ({ ...DEFAULT_ENCODING, ...patch });

describe('encoding advice', () => {
  it('says nothing about the defaults', () => {
    expect(encodingAdvice(DEFAULT_ENCODING, 'h264_nvenc')).toEqual([]);
  });

  it('warns that constant quality is for recording, where the encoder has it', () => {
    expect(encodingAdvice(e({ rateControl: 'cqp' }), 'libx264')[0]?.tone).toBe('warn');
    expect(encodingAdvice(e({ rateControl: 'cqp' }), 'h264_videotoolbox')).toEqual([]);
  });

  it('flags long keyframe intervals', () => {
    expect(encodingAdvice(e({ keyframeSec: 3 }), 'libx264')[0]?.tone).toBe('info');
    expect(encodingAdvice(e({ keyframeSec: 8 }), 'libx264')[0]?.tone).toBe('warn');
  });

  it('names what adds delay, ignoring what the encoder doesn’t do', () => {
    const [a] = encodingAdvice(e({ bFrames: 2, lookahead: true }), 'h264_nvenc');
    expect(a?.text).toContain('2 B-frames and look-ahead');
    expect(encodingAdvice(e({ bFrames: 2, lookahead: true }), 'h264_mf')).toEqual([]);
  });
});
