import { describe, expect, it } from 'vitest';
import { capsKey, connectFailed, gpuPossible } from './pipeline';

const ok = {
  sharedTextures: true,
  broken: false,
  forceCpu: false,
  encoder: 'auto',
  hardware: undefined,
} as const;

describe('gpuPossible', () => {
  it('uses the GPU when everything allows it (and the size is not known to fail)', () => {
    expect(gpuPossible(ok)).toBe(true);
    expect(gpuPossible({ ...ok, hardware: true })).toBe(true);
  });
  it.each([
    ['no shared textures', { sharedTextures: false }],
    ['broken this session', { broken: true }],
    ['forced to the CPU', { forceCpu: true }],
    ['an encoder chosen by hand', { encoder: 'h264_videotoolbox' }],
    ['the hardware said no', { hardware: false }],
  ])('not with %s', (_, patch) => {
    expect(gpuPossible({ ...ok, ...patch })).toBe(false);
  });
});

describe('connectFailed', () => {
  it('recognises a connection that never happened', () => {
    expect(connectFailed(['[tee] Error opening output rtmp://x: Connection refused'])).toBe(true);
    expect(connectFailed(['frame=  10 fps=30'])).toBe(false);
  });
});

it('capsKey names a size and rate', () => {
  expect(capsKey(1920, 1080, 60)).toBe('1920x1080@60');
});
