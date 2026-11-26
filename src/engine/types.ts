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

/** Long names for settings ("Video encoder"). */
export const ENCODER_NAMES: Record<StreamEncoderId, string> = {
  h264_videotoolbox: 'Apple VideoToolbox H.264',
  h264_nvenc: 'NVIDIA NVENC H.264',
  h264_qsv: 'Intel Quick Sync H.264',
  h264_amf: 'AMD AMF H.264',
  h264_mf: 'Media Foundation H.264',
  libx264: 'x264 (software)',
};

/** Audio bitrates offered, in kb/s. */
export const AUDIO_KBPS = [96, 128, 160, 192, 256, 320] as const;
export type AudioKbps = (typeof AUDIO_KBPS)[number];

/**
 * How the encoder spends its bitrate. CBR is what platforms ask for; VBR lets busy scenes take
 * up to half as much again; constant quality ('cqp') ignores the bitrate (for recording; most
 * platforms reject or stall on it).
 */
export const RATE_CONTROLS = ['cbr', 'vbr', 'cqp'] as const;
export type RateControl = (typeof RATE_CONTROLS)[number];

/**
 * Advanced encoder settings (Settings › Output › Advanced). The defaults are exactly what Onda
 * uses without them: CBR, a keyframe every 2 s, High profile, no B-frames, no look-ahead. They
 * apply when a specific encoder is chosen (ffmpeg encodes); 'auto' uses the GPU pipeline, whose
 * encoder keeps its own low-delay settings.
 */
export const EncodingSchema = z.object({
  rateControl: z.enum(RATE_CONTROLS).default('cbr'),
  keyframeSec: z.number().int().min(1).max(10).default(2),
  /** Encoder effort: 'auto' is Onda's choice (the performance mode's for x264). */
  preset: z.enum(['auto', 'speed', 'balanced', 'quality']).default('auto'),
  profile: z.enum(['baseline', 'main', 'high']).default('high'),
  /** B-frames sharpen motion at the same bitrate but add a frame of delay each. */
  bFrames: z.number().int().min(0).max(2).default(0),
  /** Look ahead before choosing how to spend bits (better quality, adds ~20 frames of delay). */
  lookahead: z.boolean().default(false),
  /** Spend bits where the eye looks (NVENC spatial adaptive quantisation). */
  psychoVisual: z.boolean().default(false),
  /** Quality for constant quality (lower is better and bigger). */
  cqLevel: z.number().int().min(14).max(36).default(23),
  /** AAC encoder: 'auto' is Apple's where ffmpeg has it (better sound), else ffmpeg's own. */
  audioEncoder: z.enum(['auto', 'aac', 'aac_at']).default('auto'),
});
export type Encoding = z.infer<typeof EncodingSchema>;
export const DEFAULT_ENCODING: Encoding = EncodingSchema.parse({});

/** Which encoding settings each encoder can honour (the rest are hidden for it). */
export interface EncoderCaps {
  rateControls: readonly RateControl[];
  preset: boolean;
  bFrames: boolean;
  lookahead: boolean;
  psychoVisual: boolean;
}

export const ENCODER_CAPS: Record<StreamEncoderId, EncoderCaps> = {
  h264_videotoolbox: {
    rateControls: ['cbr', 'vbr'],
    preset: true,
    bFrames: false,
    lookahead: false,
    psychoVisual: false,
  },
  h264_nvenc: {
    rateControls: RATE_CONTROLS,
    preset: true,
    bFrames: true,
    lookahead: true,
    psychoVisual: true,
  },
  h264_qsv: {
    rateControls: RATE_CONTROLS,
    preset: true,
    bFrames: true,
    lookahead: false,
    psychoVisual: false,
  },
  h264_amf: {
    rateControls: ['cbr', 'vbr'],
    preset: true,
    bFrames: true,
    lookahead: false,
    psychoVisual: false,
  },
  h264_mf: {
    rateControls: ['cbr', 'vbr'],
    preset: false,
    bFrames: false,
    lookahead: false,
    psychoVisual: false,
  },
  libx264: {
    rateControls: RATE_CONTROLS,
    preset: true,
    bFrames: true,
    lookahead: true,
    psychoVisual: false,
  },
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
      audioKbps: z.literal(AUDIO_KBPS).default(160),
      /** 'auto' picks the best hardware encoder this computer has. */
      encoder: z.string().max(40).default('auto'),
    })
    .default({ height: 720, fps: 30, videoKbps: 3500, audioKbps: 160, encoder: 'auto' }),
  /**
   * How hard the stream works the computer. Auto picks Light, Balanced or Quality for this
   * computer (or from the benchmark); Custom uses the quality values as set.
   */
  performance: z.enum(['auto', 'light', 'balanced', 'quality', 'custom']).default('auto'),
  /** Simple: the performance mode decides everything. Advanced: `quality` and `encoding` as set. */
  outputMode: z.enum(['simple', 'advanced']).default('simple'),
  encoding: EncodingSchema.prefault({}),
  /**
   * While live, if this computer still can't keep up 30 s after the warning, switch the stream
   * to the next lighter mode by itself (a 2–3 s pause for viewers; at most once a minute).
   */
  autoLighten: z.boolean().default(false),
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
  /** The bitrate going out (kb/s): ffmpeg's reading, else the recording's growth, else the target. */
  kbps: number;
  /** Where `kbps` came from: ffmpeg gives none when sending to several outputs or into an MP4. */
  kbpsSource?: 'measured' | 'target';
  /** Encoding speed: 1 = keeping up; below 0.95 the computer is struggling. */
  speed: number;
  /** Frames the encoder couldn't take in time. */
  dropped: number;
  /** Of those, the ones late because the upload stalled (not the computer's doing). */
  droppedUpload?: number;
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
  /**
   * 'upload': the upload can't carry even the lowest bitrate at this size (try Light);
   * 'computer': this computer can't encode fast enough (try Light, close other apps).
   */
  advice?: 'upload' | 'computer' | null;
  /** The picture being sent now (height and frame rate; absent until encoding). */
  height?: number;
  frameRate?: number;
  /**
   * The stream runs lighter than the settings, for this session: 'user' (Lighten stream) or
   * 'auto' (Lighten by itself). Null at the settings' own mode.
   */
  lightened?: 'user' | 'auto' | null;
  /** A lighter mode exists (Lighten stream can be offered). */
  canLighten?: boolean;
  /** The studio eases off its own work for the stream (Edit paused, effects at half rate). */
  easeOff?: boolean;
  /** Lightened and steady for 2 minutes: going back up is offered (auto-lighten off). */
  canRestore?: boolean;
  /** The mode going back up returns to (null: not lightened). */
  restoreTo?: { height: number; fps: number } | null;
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
