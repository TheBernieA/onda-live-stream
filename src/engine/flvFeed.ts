import { Backlog } from './backlog';
import { FLV_HEADER, flvFrame, flvSequenceHeader } from './flv';

/** About this much video waiting for ffmpeg: skip ahead to the next keyframe. */
const MAX_BACKLOG_S = 1.2;
/** After a skip, the next keyframe is taken only once less than this is waiting. */
const RESUME_BACKLOG_S = 0.3;

/** An encoded frame from the GPU pipeline's page encoder. */
export interface EncodedChunk {
  data: Uint8Array;
  key: boolean;
  /** When it was made, ms since encoding started. */
  ms: number;
  /** The encoder's configuration record (avcC), on keyframes. */
  config: Uint8Array | null;
}

export interface FeedStep {
  /** Bytes for ffmpeg's stdin now (null: nothing this time). */
  write: Buffer | null;
  /** Ask the encoder for a keyframe (once per wait). */
  askKey: boolean;
  /** The stream's first frame went out: picture and sound start together from here. */
  first: boolean;
}

const NOTHING: FeedStep = { write: null, askKey: false, first: false };

/**
 * The GPU pipeline's way into ffmpeg (Lampstand's writeVideo): encoded frames become an FLV
 * stream with each frame's real time. Every (re)start opens at a keyframe with its configuration
 * (it carries the picture size ffmpeg needs first). When ffmpeg can't take video as fast as it's
 * made (a slow or stalled upload), rather than let the stream fall further behind live it skips
 * ahead to the next keyframe once about a second is waiting: the picture jumps, the delay
 * doesn't grow. Measured in seconds of video, not bytes (a still picture is tiny).
 */
export class FlvFeed {
  private readonly backlog = new Backlog();
  private waitForKey = true;
  /** A fresh encoder starts with a keyframe: no need to ask. */
  private keyAsked = true;
  private open = false;
  /** The configuration record the stream was last given. */
  private config: Uint8Array | null = null;
  private base = 0;
  private started = false;
  /** Video bytes and frames written, and skips to a keyframe (for the logs and the bitrate). */
  bytes = 0;
  frames = 0;
  skips = 0;

  /** A new ffmpeg: the next frame that goes out is a keyframe that opens a new FLV stream. */
  reset(): void {
    this.backlog.reset();
    this.waitForKey = true;
    this.keyAsked = true;
    this.open = false;
    this.config = null;
    this.base = 0;
    this.started = false;
    this.bytes = 0;
    this.frames = 0;
    this.skips = 0;
  }

  /** Seconds of video waiting, given the bytes ffmpeg hasn't taken yet. */
  waiting(pending: number): number {
    return this.backlog.seconds(pending);
  }

  /** What to do with this frame, `pending` being the bytes still waiting in ffmpeg's stdin. */
  push(c: EncodedChunk, pending: number): FeedStep {
    if (this.waitForKey) {
      if (this.open && this.backlog.seconds(pending) > RESUME_BACKLOG_S) return NOTHING;
      if (!c.key) {
        if (this.keyAsked) return NOTHING;
        this.keyAsked = true;
        return { ...NOTHING, askKey: true };
      }
    }
    let head: Buffer | null = null;
    if (!this.open) {
      if (!c.config) return NOTHING; // a keyframe without its configuration: wait for the next
      head = Buffer.concat([FLV_HEADER, flvSequenceHeader(c.config)]);
      this.open = true;
      this.config = c.config;
      this.base = c.ms;
    } else if (c.key && c.config && !sameBytes(c.config, this.config)) {
      // The encoder rebuilt its session (a bitrate change can, on some platforms): its picture
      // parameters may differ, and frames decoded with the old ones come out garbled.
      head = flvSequenceHeader(c.config, c.ms - this.base);
      this.config = c.config;
    }
    this.waitForKey = false;
    const first = !this.started;
    this.started = true;
    // Too far behind: the frames already queued still count until ffmpeg takes them.
    if (!head && this.backlog.seconds(pending) > MAX_BACKLOG_S) {
      this.waitForKey = true;
      this.keyAsked = false;
      this.skips += 1;
      return { write: null, askKey: false, first };
    }
    const tag = flvFrame(c.data, c.key, c.ms - this.base);
    this.backlog.add(tag.length, c.ms);
    this.bytes += c.data.byteLength;
    this.frames += 1;
    return { write: head ? Buffer.concat([head, tag]) : tag, askKey: false, first };
  }
}

const sameBytes = (a: Uint8Array, b: Uint8Array | null): boolean =>
  b !== null && a.byteLength === b.byteLength && a.every((v, i) => v === b[i]);
