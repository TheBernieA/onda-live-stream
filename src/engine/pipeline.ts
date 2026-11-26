/**
 * Which pipeline a stream runs on (docs/engine.md). GPU: the stream window's picture stays on
 * the GPU as shared textures and its page encodes it in hardware (WebCodecs); ffmpeg only
 * packages and sends. CPU: the picture is copied to main and ffmpeg encodes.
 */

/** How the hardware encoder's answer for a size is remembered. */
export const capsKey = (width: number, height: number, fps: number): string =>
  `${width}x${height}@${fps}`;

export interface PipelineFacts {
  /** This Electron can share offscreen pictures as GPU textures. */
  sharedTextures: boolean;
  /** The hardware encoder failed earlier this session. */
  broken: boolean;
  /** ONDA_STREAM_PIPELINE=cpu (measurements, or a machine where the GPU path misbehaves). */
  forceCpu: boolean;
  /** The encoder setting: only 'auto' may use the page's encoder (a chosen one means ffmpeg). */
  encoder: string;
  /** What the hardware encoder said about this size (undefined: not asked yet). */
  hardware: boolean | undefined;
}

/** Can this stream use the GPU pipeline? (A size not asked about yet counts as yes.) */
export function gpuPossible(f: PipelineFacts): boolean {
  return (
    f.sharedTextures && !f.broken && !f.forceCpu && f.encoder === 'auto' && f.hardware !== false
  );
}

/** ffmpeg's lines saying an output couldn't be opened (a connection that didn't happen). */
const CONNECT_FAILED =
  /error opening output|could not open|could not write header|nothing was written|connection refused|input\/output error|handshake|tls|ssl|server error|end of file/i;

export const connectFailed = (lines: readonly string[]): boolean =>
  lines.some((l) => CONNECT_FAILED.test(l));

/**
 * A first start that has sent nothing after this long is stuck (a connection that hangs rather
 * than fails): try the services' other addresses, once.
 */
export const STUCK_START_MS = 15_000;

/** ffmpeg stopping within this long of starting is a start that failed (not a dropped stream). */
export const QUICK_EXIT_MS = 5_000;

/**
 * Live this long before the stream counts as having been on air (a later drop is then an
 * outage, reconnected quietly). Stream outputs write through a queue, so ffmpeg's clock runs
 * even while a server never answers; a connection that isn't getting through times out within
 * 5 s (STALLED_WRITE_US), well inside this.
 */
export const ON_AIR_MS = 10_000;
