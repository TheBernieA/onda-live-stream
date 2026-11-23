import { describe, expect, it } from 'vitest';
import { videoCodecArgs } from './ffmpegArgs';
import { DEFAULT_ENCODING, StreamSettingsSchema } from './types';

const rate = ['-b:v', '3500k', '-maxrate', '3500k', '-bufsize', '3500k'];
const gop = ['-g', '60', '-keyint_min', '60'];
const o = { fps: 30, videoKbps: 3500 } as const;

/** The arguments every encoder had before encoding settings existed: the defaults must keep them. */
const BEFORE = {
  h264_videotoolbox: [
    '-c:v',
    'h264_videotoolbox',
    '-realtime',
    '1',
    '-allow_sw',
    '1',
    '-profile:v',
    'high',
    ...rate,
    ...gop,
  ],
  h264_nvenc: [
    '-c:v',
    'h264_nvenc',
    '-preset',
    'p4',
    '-tune',
    'll',
    '-rc',
    'cbr',
    '-profile:v',
    'high',
    '-bf',
    '0',
    '-zerolatency',
    '1',
    ...rate,
    ...gop,
  ],
  h264_qsv: [
    '-c:v',
    'h264_qsv',
    '-preset',
    'veryfast',
    '-profile:v',
    'high',
    '-bf',
    '0',
    '-async_depth',
    '1',
    ...rate,
    ...gop,
  ],
  h264_amf: [
    '-c:v',
    'h264_amf',
    '-usage',
    'lowlatency',
    '-rc',
    'cbr',
    '-profile:v',
    'high',
    '-bf',
    '0',
    ...rate,
    ...gop,
  ],
  h264_mf: [
    '-c:v',
    'h264_mf',
    '-hw_encoding',
    '1',
    '-rate_control',
    'cbr',
    '-scenario',
    'camera_record',
    '-profile:v',
    '100',
    '-bf',
    '0',
    ...rate,
    ...gop,
  ],
  libx264: [
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-tune',
    'zerolatency',
    '-profile:v',
    'high',
    '-sc_threshold',
    '0',
    ...rate,
    ...gop,
  ],
} as const;

describe('encoding settings', () => {
  it('default settings give exactly the arguments Onda always used', () => {
    for (const [encoder, args] of Object.entries(BEFORE)) {
      expect(videoCodecArgs({ ...o, encoder: encoder as keyof typeof BEFORE })).toEqual(args);
    }
  });
});

const tuned = (
  encoder: Parameters<typeof videoCodecArgs>[0]['encoder'],
  t: Partial<typeof DEFAULT_ENCODING>,
) => videoCodecArgs({ ...o, encoder, tuning: { ...DEFAULT_ENCODING, ...t } });
const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

describe('advanced encoding', () => {
  it('VBR lets busy scenes take half as much again', () => {
    const a = tuned('libx264', { rateControl: 'vbr' });
    expect(after(a, '-b:v')).toBe('3500k');
    expect(after(a, '-maxrate')).toBe('5250k');
    expect(after(a, '-bufsize')).toBe('7000k');
    expect(after(tuned('h264_nvenc', { rateControl: 'vbr' }), '-rc')).toBe('vbr');
    expect(after(tuned('h264_amf', { rateControl: 'vbr' }), '-rc')).toBe('vbr_peak');
  });

  it('constant quality drops the bitrate for a quality level', () => {
    const x = tuned('libx264', { rateControl: 'cqp', cqLevel: 20 });
    expect(after(x, '-crf')).toBe('20');
    expect(x).not.toContain('-b:v');
    const n = tuned('h264_nvenc', { rateControl: 'cqp', cqLevel: 20 });
    expect(after(n, '-rc')).toBe('constqp');
    expect(after(n, '-qp')).toBe('20');
  });

  it('falls back to CBR where an encoder has no constant quality', () => {
    const vt = tuned('h264_videotoolbox', { rateControl: 'cqp' });
    expect(after(vt, '-maxrate')).toBe('3500k');
  });

  it('sets the keyframe interval in seconds', () => {
    const a = tuned('h264_qsv', { keyframeSec: 4 });
    expect(after(a, '-g')).toBe('120');
    expect(after(a, '-keyint_min')).toBe('120');
  });

  it('maps effort presets per encoder', () => {
    expect(after(tuned('h264_nvenc', { preset: 'quality' }), '-preset')).toBe('p6');
    expect(after(tuned('libx264', { preset: 'speed' }), '-preset')).toBe('superfast');
    expect(after(tuned('h264_amf', { preset: 'quality' }), '-quality')).toBe('quality');
    expect(after(tuned('h264_videotoolbox', { preset: 'speed' }), '-prio_speed')).toBe('1');
    // Auto keeps the performance mode's x264 preset.
    expect(
      after(videoCodecArgs({ ...o, encoder: 'libx264', x264Preset: 'superfast' }), '-preset'),
    ).toBe('superfast');
  });

  it('B-frames, look-ahead and spatial AQ where the encoder has them', () => {
    const n = tuned('h264_nvenc', { bFrames: 2, lookahead: true, psychoVisual: true });
    expect(after(n, '-bf')).toBe('2');
    expect(after(n, '-rc-lookahead')).toBe('20');
    expect(n).not.toContain('-zerolatency');
    expect(after(n, '-spatial-aq')).toBe('1');
    const x = tuned('libx264', { bFrames: 1, lookahead: true });
    expect(after(x, '-bf')).toBe('1');
    expect(after(x, '-rc-lookahead')).toBe('20');
    // Media Foundation can't: settings are ignored rather than breaking the stream.
    expect(after(tuned('h264_mf', { bFrames: 2 }), '-bf')).toBe('0');
  });

  it('profile, with no B-frames on Baseline', () => {
    const a = tuned('h264_nvenc', { profile: 'baseline', bFrames: 2 });
    expect(after(a, '-profile:v')).toBe('baseline');
    expect(after(a, '-bf')).toBe('0');
    expect(after(tuned('h264_mf', { profile: 'main' }), '-profile:v')).toBe('77');
  });
});

describe('stream settings', () => {
  it('fill in encoding defaults for settings saved before they existed', () => {
    const s = StreamSettingsSchema.parse({});
    expect(s.outputMode).toBe('simple');
    expect(s.encoding).toEqual(DEFAULT_ENCODING);
    expect(StreamSettingsSchema.parse({ encoding: { bFrames: 1 } }).encoding.keyframeSec).toBe(2);
  });
});
