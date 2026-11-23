import type { StreamEncoderId } from '../engine/types';

/**
 * Onda's IPC: channel names and what crosses them. Shared by main and the preload (names and
 * types only, so the sandboxed preload stays tiny).
 */
export const Channels = {
  /** Which encoders work on this computer (asked by Settings › Output). */
  detectEncoders: 'onda:detect-encoders',
} as const;

export interface EncoderSupport {
  /** An ffmpeg was found (none: streaming can't start, see docs/engine.md). */
  ffmpeg: boolean;
  /** H.264 encoders that encoded test frames on this computer (in ffmpeg's order). */
  video: StreamEncoderId[];
  /** Apple's AAC encoder is available (macOS builds of ffmpeg). */
  appleAac: boolean;
}
