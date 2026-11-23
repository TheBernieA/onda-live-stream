import { z } from 'zod';

/**
 * The streaming engine's own types: settings, destinations, encoders, and what the engine
 * reports. Ported from Lampstand (packages/core/src/schemas/stream.ts and the stream parts of
 * packages/ipc-contract); Lampstand's picture/words/cover settings are left out.
 */

/**
 * The H.264 encoders driven through ffmpeg, best first (each platform has its own hardware one;
 * libx264 always works). 'auto' picks the best that works on this computer.
 */
export const STREAM_ENCODERS = [
  'h264_videotoolbox',
  'h264_nvenc',
  'h264_qsv',
  'h264_amf',
  'h264_mf',
  'libx264',
] as const;
export type StreamEncoderId = (typeof STREAM_ENCODERS)[number];

/** Short names for a readout ('webcodecs': the GPU pipeline's hardware encoder). */
export const ENCODER_SHORT_NAMES: Record<StreamEncoderId | 'webcodecs', string> = {
  h264_videotoolbox: 'VideoToolbox',
  h264_nvenc: 'NVENC',
  h264_qsv: 'Quick Sync',
  h264_amf: 'AMF',
  h264_mf: 'Media Foundation',
  libx264: 'x264',
  webcodecs: 'GPU · hardware encoder',
};

/** A place the stream goes. Its key is stored encrypted, never here. */
export const StreamDestinationSchema = z.object({
  id: z.string().min(1).max(64),
  /**
   * 'direct' is a direct link to a receiver you run (OBS, vMix, VLC, a decoder box): SRT or
   * MPEG-TS over UDP, with well under a second of delay and no service in between.
   */
  kind: z.enum(['youtube', 'facebook', 'custom', 'direct']),
  name: z.string().min(1).max(60),
  /**
   * Custom destinations: the RTMP(S) ingest address (the key is added after it). Direct links:
   * the receiver's address (srt://host:port or udp://host:port).
   */
  url: z.string().max(500).default(''),
  enabled: z.boolean().default(true),
});
export type StreamDestination = z.infer<typeof StreamDestinationSchema>;

/** Stream and recording settings. */
export const StreamSettingsSchema = z.object({
  destinations: z.array(StreamDestinationSchema).max(8).default([]),
  quality: z
    .object({
      height: z.union([z.literal(540), z.literal(720), z.literal(1080)]).default(720),
      fps: z.union([z.literal(30), z.literal(60)]).default(30),
      videoKbps: z.number().int().min(800).max(20_000).default(3500),
      audioKbps: z.union([z.literal(128), z.literal(160), z.literal(192)]).default(160),
      /** 'auto' picks the best hardware encoder this computer has. */
      encoder: z.string().max(40).default('auto'),
    })
    .default({ height: 720, fps: 30, videoKbps: 3500, audioKbps: 160, encoder: 'auto' }),
  /**
   * How hard the stream works the computer. Auto picks Light, Balanced or Quality for this
   * computer (or from the benchmark); Custom uses the quality values as set.
   */
  performance: z.enum(['auto', 'light', 'balanced', 'quality', 'custom']).default('auto'),
  /** The last benchmark result: the best mode it managed, and when. */
  benchmark: z
    .object({
      at: z.string().max(40),
      mode: z.enum(['light', 'balanced', 'quality']),
      encoder: z.string().max(40),
    })
    .nullable()
    .default(null),
  recording: z
    .object({
      /** Where recordings go (null: the platform's Movies/Videos folder). */
      folder: z.string().max(1000).nullable().default(null),
      recordWhileStreaming: z.boolean().default(true),
    })
    .default({ folder: null, recordWhileStreaming: true }),
});
export type StreamSettings = z.infer<typeof StreamSettingsSchema>;

/** Recommended video bitrate for a size and frame rate, in kb/s (YouTube's guidance, rounded). */
export const recommendedKbps = (height: number, fps: number): number =>
  height >= 1080 ? (fps > 30 ? 9000 : 6000) : fps > 30 ? 5000 : 3500;

/**
 * An NDI feed: Onda as a source other software sees on the network (OBS, vMix, a streaming
 * PC, NDI Studio Monitor). 'program': the scene as streamed; 'preview': the scene being prepared.
 * (Lampstand also had 'words' over transparency, for keying lyrics.)
 */
export const NdiFeedSchema = z.object({
  id: z.string().min(1).max(64),
  /** The source name receivers see ("Onda (Program)"). */
  name: z.string().min(1).max(60),
  content: z.enum(['program', 'preview']).default('program'),
  height: z.union([z.literal(720), z.literal(1080)]).default(1080),
  fps: z.union([z.literal(30), z.literal(60)]).default(30),
  /** Send the stream mix's sound with it. */
  sound: z.boolean().default(true),
  enabled: z.boolean().default(true),
});
export type NdiFeed = z.infer<typeof NdiFeedSchema>;

/** One destination's state while streaming. */
export interface StreamDestinationStatus {
  id: string;
  name: string;
  state: 'connecting' | 'ok' | 'failed';
  /** Why it stopped, in the encoder's words (stream key hidden). */
  reason?: string;
}

/** The stream / recording as a UI sees it (sent on every change). */
export interface StreamStatus {
  state: 'idle' | 'starting' | 'live' | 'stopping';
  streaming: boolean;
  recording: boolean;
  /** When it started (ISO), for the timer. */
  since: string | null;
  fps: number;
  kbps: number;
  /** Encoding speed: 1 = keeping up; below 0.95 the computer is struggling. */
  speed: number;
  /** Frames the encoder couldn't take in time. */
  dropped: number;
  /** How far behind live the stream is as it leaves this computer, in ms (null until known). */
  delayMs: number | null;
  /** The bitrate the stream has lowered itself to, to fit the upload (kb/s); null at full rate. */
  adaptedKbps: number | null;
  /** Live, but the stream mix has had no sound for a while. */
  silent: boolean;
  /** This computer's ffmpeg can send SRT (direct links); null until asked. */
  srt: boolean | null;
  destinations: StreamDestinationStatus[];
  /** The file being written, if recording. */
  recordingPath: string | null;
  /** The last problem, as a key the UI turns into words. */
  error: string | null;
  /** 'gpu': shared textures + WebCodecs hardware encoder (ffmpeg only packages); 'cpu': raw frames to ffmpeg. */
  pipeline: 'gpu' | 'cpu';
}

/** A picture on the GPU as a page receives it (a WebCodecs VideoFrame; close it when done). */
export interface GpuFrame {
  readonly displayWidth: number;
  readonly displayHeight: number;
  close(): void;
}

/** What the encoding page is asked to encode. */
export interface EncodeConfig {
  width: number;
  height: number;
  fps: number;
  kbps: number;
}

/** What the encoding page reports about its hardware encoder. */
export type EncoderReport =
  | { type: 'caps'; width: number; height: number; fps: number; hardware: boolean }
  | {
      type: 'stats';
      encoded: number;
      dropped: number;
      /** How long the encoder took per frame over the last second, in ms (average). */
      encodeMs: number;
    }
  | { type: 'error'; message: string };

/**
 * How the encoding page talks to the main process (Lampstand's StreamApi, cut to the encoder's
 * needs): commands in, encoded frames and reports out.
 */
export interface EncoderChannel {
  /** Each new picture, as a frame on the GPU (a WebCodecs VideoFrame; close it when done). */
  onFrame(cb: (frame: GpuFrame) => void): void;
  /** Start encoding, change the bitrate on the fly, ask for a keyframe, or stop (null). */
  onEncode(
    cb: (cmd: EncodeConfig | { keyframe: true } | { bitrate: number } | null) => void,
  ): () => void;
  /**
   * An encoded H.264 frame (AVCC), with when it was made (µs since encoding started) and, on
   * keyframes, the encoder's configuration record (avcC).
   */
  sendVideo(data: Uint8Array, key: boolean, timestampUs: number, config?: Uint8Array): void;
  reportEncoder(r: EncoderReport): void;
}
