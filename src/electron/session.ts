import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { constants as osConstants, cpus, setPriority, totalmem } from 'node:os';
import { join } from 'node:path';
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';
import { lookup } from 'node:dns/promises';
import { createInterface } from 'node:readline';
import type { Writable } from 'node:stream';
import { AudioClock } from '../engine/audioClock';
import { pcmPeak, SoundWatch } from '../engine/soundWatch';
import { BitrateController } from '../engine/bitrate';
import { resolveDestinations } from '../engine/destinations';
import {
  findFfmpeg,
  hasGoodTls,
  probeAacEncoder,
  probeEncoders,
  probeProtocols,
  tlsOptionsFor,
} from '../engine/ffmpeg';
import {
  buildArgs,
  destinationFailure,
  encoderFailed,
  freeName,
  hasFallbackIngest,
  parseConnected,
  parseProgress,
  pickEncoder,
  recordingName,
  redactKeys,
  splitLevel,
} from '../engine/ffmpegArgs';
import { FlvFeed } from '../engine/flvFeed';
import { FramePump } from '../engine/framePump';
import { DipTrace, type DipEnd, type DipSummary } from '../engine/dipTrace';
import type { HealthSample } from '../engine/health';
import {
  capsKey,
  connectFailed,
  gpuPossible,
  ON_AIR_MS,
  QUICK_EXIT_MS,
  STUCK_START_MS,
} from '../engine/pipeline';
import { Recovery, RESTORE_SAMPLES } from '../engine/recovery';
import { anyReachable, endpointOf, type Endpoint } from '../engine/reachability';
import { floorFor, UploadGuard, BEHIND_MS } from '../engine/uploadGuard';
import type { Logger } from '../engine/logger';
import {
  lighterProfile,
  resolvePerformance,
  streamSize,
  type StreamProfile,
} from '../engine/performance';
import type { EncodeConfig, EncoderReport, StreamSettings, StreamStatus } from '../engine/types';
import type { EncodedFrame, ProgramWindow } from './programWindow';
import { recordingFolder, toEngineDestination, type SessionDestination } from './sessionPlan';
import { noteActivity } from './stallWatch';
import { sharedTexturesAvailable } from './textureRelay';

/** Restarts after ffmpeg stops on its own: 2, 5, 10, 20 s, then every 30 s (10 tries). */
const BACKOFF_MS = [2000, 5000, 10_000, 20_000, 30_000];
const MAX_RESTARTS = 10;
/** Live this long without trouble: the next failure starts the backoff over. */
const STEADY_MS = 60_000;
/** Stopping: ffmpeg gets this long to finish the files, then it's killed. */
const STOP_GRACE_MS = 6000;
/**
 * Restarting to drop a backlog or change mode, with nothing being recorded: ffmpeg gets only
 * this long. Given the full grace it spends it pushing the very backlog being dropped through
 * the slow connection (measured live: a 7 s gap for viewers, 6 s of it waiting).
 */
const QUICK_STOP_MS = 300;
/**
 * After the stream has been live, a dropped connection is retried quietly for this long (the
 * internet coming back after a few minutes keeps the stream going) before it's given up.
 */
const RECONNECT_WINDOW_MS = Number(process.env.ONDA_RECONNECT_WINDOW_MS) || 10 * 60_000;
/** While the network is down: how often to check whether it's back (quick at first). */
const RECONNECT_CHECK_MS = [1_000, 2_000, 3_000, 5_000];
/**
 * After a restart that reached the server but still didn't get through: wait longer before the
 * next (each restart splits a recording and briefly interrupts any channel that's still fine).
 */
const RECONNECT_TRY_MS = [5_000, 10_000, 20_000, 30_000];
/** Health samples (speed, late frames) this often while live. */
const HEALTH_SAMPLE_MS = 2000;
/**
 * The first seconds after the encoder starts don't count towards "this computer can't keep
 * up" (start-up costs: a late-frame burst there tripped a false warning on an M3).
 */
const WARM_UP_MS = 20_000;
/** Behind by more than this, late frames are the upload's (ffmpeg isn't taking input). */
const UPLOAD_LATE_MS = 1000;
/**
 * ffmpeg reports progress every second; silent this long, it's blocked on its outputs (the
 * upload), even while the delay reading still looks fine: the stream outputs' queue (use_fifo)
 * hides the first seconds of a stall from it, and frames are already late by then.
 */
const PROGRESS_STALE_MS = 2000;
/** One "stream health" line in the log this often while encoding. */
const HEALTH_LOG_MS = 10_000;
/** Wait at most this long for the stream window's first frame. */
const FIRST_FRAME_MS = 4000;
/** Wait at most this long to hear whether the hardware encoder can do a size. */
const CAPS_TIMEOUT_MS = 4000;
/** GPU pipeline: the sound is topped up to the clock this often (no frame pump to do it). */
const AUDIO_TICK_MS = 20;

export interface SessionRequest {
  stream: boolean;
  record: boolean;
  destinations: SessionDestination[];
  settings: StreamSettings;
}

const idle = (): StreamStatus => ({
  state: 'idle',
  streaming: false,
  recording: false,
  since: null,
  fps: 0,
  kbps: 0,
  speed: 0,
  dropped: 0,
  delayMs: null,
  adaptedKbps: null,
  silent: false,
  srt: null,
  destinations: [],
  recordingPath: null,
  error: null,
  pipeline: 'cpu',
});

export interface SessionDeps {
  program: ProgramWindow;
  getKey: (destinationId: string) => Promise<string | null>;
  /** The OS Movies/Videos folder. */
  videosDir: string;
  post: (status: StreamStatus) => void;
  log: Logger;
}

/**
 * The live session (docs/engine.md; Lampstand's StreamController, CPU pipeline): the stream
 * window paints Live at the stream's size, its frames go to ffmpeg on the wall clock
 * (FramePump) with its sound (AudioClock), and ffmpeg encodes and sends to every channel at once
 * (tee), recording alongside if asked. If ffmpeg stops on its own it's restarted with backoff
 * (a recording continues as a new part).
 */
export class Session {
  private status: StreamStatus = idle();
  private want = { stream: false, record: false };
  private request: Omit<SessionRequest, 'stream' | 'record'> | null = null;
  private child: ChildProcess | null = null;
  private pump: FramePump | null = null;
  private audio: AudioClock | null = null;
  /** Whether the stream has any sound (a muted mic looks fine from the studio). */
  private readonly sound = new SoundWatch();
  /** Guards every await: a newer start or stop overtakes an older one. */
  private seq = 0;
  private restarts = 0;
  private part = 1;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  /** How late main's timers ran (a blocked main process holds frames back). */
  private loopDelay: IntervalHistogram | null = null;
  /** Every 2 s while encoding: is the computer keeping up? (isStruggling) */
  private sampleTimer: ReturnType<typeof setInterval> | null = null;
  private samples: HealthSample[] = [];
  /** When this encoder run started, and its late frames that were the upload's. */
  private encoderStarted = 0;
  /** When ffmpeg last reported progress (performance.now()); 0: not yet in this run. */
  private progressAt = 0;
  private droppedUpload = 0;
  /** What the encoder runs at now, and a lighter one chosen this session (Lighten stream). */
  private profile: StreamProfile | null = null;
  private lighter: StreamProfile | null = null;
  private lightenedBy: 'user' | 'auto' | null = null;
  /** The modes stepped down from, newest last (going back up pops them). */
  private heavier: StreamProfile[] = [];
  /** Can't keep up: when to warn, ease off, lighten, and come back (engine/recovery.ts). */
  private recovery = new Recovery(false);
  /** What the encoder was asked to send (video + sound, kb/s), and the recording's real rate. */
  private targetKbps = 0;
  private fileKbps = 0;
  /** The stream window's paints since the last health line. */
  private paints = 0;
  private lastPost = 0;
  private postTimer: ReturnType<typeof setTimeout> | null = null;
  /** ffmpeg's last lines (for failure reasons). */
  private tail: string[] = [];
  /** Per run: which tee output is which destination. */
  private outputs: string[] = [];
  /** Keeps the stream within the upload (CPU pipeline: restarts lower). One per session. */
  private guard: UploadGuard | null = null;
  /** The next restart throws the current run's output away (catch-up, mode change). */
  private dropBacklog = false;
  /** Each upload dip's shape, for the log (engine/dipTrace.ts). */
  private dips = new DipTrace();
  /** The channels' servers, to check the network before a restart. */
  private endpoints: Endpoint[] = [];
  /** Frames the pump had dropped when the stream went live (start-up isn't counted). */
  private droppedAtLive = 0;
  /** The stream has been on air this session: a drop is then reconnected, not ended. */
  private everLive = false;
  /** When the current outage began; null while connected. */
  private outageSince: number | null = null;
  /** Network checks, and restarts that didn't get through, since the outage began. */
  private checks = 0;
  private reconnectTries = 0;
  /** Waiting to check the network or to restart (one attempt at a time). */
  private reconnecting = false;
  /** Channels that dropped and are being reconnected. */
  private down = new Set<string>();
  /** Each channel's server (for checking the network before a restart). */
  private endpointById = new Map<string, Endpoint>();
  /**
   * This run's stream servers that answered (ffmpeg connected to them), how many connections
   * opened, and each channel's server addresses (its name and what the name resolves to: ffmpeg
   * reports the address it connected to). LIVE waits for a server to answer: ffmpeg's clock
   * runs through the output queue even when none does.
   */
  private answered = new Set<string>();
  private connections = 0;
  private addressesById = new Map<string, Set<string>>();
  /** Which pipeline this run encodes on (docs/engine.md). */
  private pipeline: 'gpu' | 'cpu' = 'cpu';
  /** What the hardware encoder said about each size (capsKey), and who's waiting to hear. */
  private readonly gpuCaps = new Map<string, boolean>();
  private capsWaiters: (() => void)[] = [];
  /** The hardware encoder failed this session: the CPU pipeline from now on. */
  private gpuBroken = false;
  /** GPU pipeline: encoded frames into ffmpeg as FLV (keyframes, skipping ahead). */
  private readonly flv = new FlvFeed();
  /** GPU pipeline: the page is encoding (sound is written only from its first frame). */
  private encodeLive = false;
  private audioTimer: ReturnType<typeof setInterval> | null = null;
  /** GPU pipeline: the page's encoder counts, and its time per frame (ms). */
  private pageEncoded = 0;
  private pageDropped = 0;
  private encodeMs = 0;
  /** GPU pipeline: video bytes at the last progress line (the bitrate actually sent). */
  private rateAt = 0;
  private rateBytes = 0;
  /**
   * GPU pipeline: keeps the stream within the upload by changing the encoder's bitrate on the
   * fly (no restart). The CPU pipeline uses the upload guard instead; never both.
   */
  private readonly abr = new BitrateController(3500);
  /** The mode the bitrate controller was last set up for (a new one starts it afresh). */
  private abrTarget = 0;
  /** Channels using their service's other address this session (the first didn't connect). */
  private readonly altIngest = new Set<string>();
  /** Hardware encoders that failed at once this session (ffmpeg then uses another). */
  private readonly brokenEncoders = new Set<string>();
  /** Watches a first start: nothing sent after STUCK_START_MS means it's stuck. */
  private stuckTimer: ReturnType<typeof setTimeout> | null = null;
  /** Live, but not yet long enough to count as on air (ON_AIR_MS). */
  private confirmTimer: ReturnType<typeof setTimeout> | null = null;
  /** Back after an outage: ends the outage once it has stayed up (endOutageIfThrough). */
  private backTimer: ReturnType<typeof setTimeout> | null = null;
  private backSeq = -1;

  constructor(private readonly d: SessionDeps) {
    d.program.onVideo((f) => this.writeVideo(f));
    d.program.onEncoderReport((r) => this.onEncoderReport(r));
    // The stream window crashed and came back, or reloaded: an encoder on its page has to start
    // again.
    d.program.onReopen(() => {
      if (this.pipeline !== 'gpu' || !this.child) return;
      this.d.log.warn(
        'stream window reopened or reloaded while encoding on the GPU; restarting the encoder',
      );
      if (this.want.record) this.part += 1;
      this.dropBacklog = true;
      void this.spawnEncoder();
    });
  }

  /** ffmpeg's process id while encoding (for its CPU and memory in the Health panel). */
  get encoderPid(): number | null {
    return this.child?.pid ?? null;
  }

  get current(): StreamStatus {
    return this.status;
  }

  /** The channels on this platform being streamed to now (ids). */
  streamingTo(platform: SessionDestination['platform']): string[] {
    if (!this.want.stream || !this.request) return [];
    return this.request.destinations
      .filter((x) => x.enabled && x.platform === platform)
      .map((x) => x.id);
  }

  /** Go live and/or record (adds to what's running; a change restarts the encoder). */
  start(req: SessionRequest): void {
    this.d.log.info('start requested', { stream: req.stream, record: req.record });
    this.request = { destinations: req.destinations, settings: req.settings };
    const next = { stream: this.want.stream || req.stream, record: this.want.record || req.record };
    if (next.stream === this.want.stream && next.record === this.want.record && this.child) return;
    // A new session (nothing running, or the last one still finishing its files): forget the
    // last one's outage.
    const fresh = !this.child && (this.status.state === 'idle' || this.status.state === 'stopping');
    if (fresh) {
      this.seq++; // the last session's stop mustn't close this one's window when ffmpeg exits
      this.everLive = false;
      this.outageSince = null;
      this.down.clear();
      this.lighter = null;
      this.lightenedBy = null;
      this.heavier = [];
      this.recovery = new Recovery(req.settings.autoLighten);
      this.altIngest.clear();
      this.abrTarget = 0;
      this.dips = new DipTrace();
      if (this.stuckTimer) clearTimeout(this.stuckTimer);
      this.stuckTimer = null;
      // Adding Record to a running stream keeps these: the upload guard's lowered rate is what
      // the upload carries.
      this.restarts = 0;
      this.guard = null;
    }
    // A recording that starts now is part 1; one that carries on through the restart is the
    // next part.
    const recordingGoesOn = this.want.record && next.record && !fresh;
    this.part = recordingGoesOn ? this.part + 1 : 1;
    this.want = next;
    void this.spawnEncoder();
  }

  /**
   * This computer can't keep up: restart the encoder one mode lighter (viewers see a 2–3 s
   * pause; a recording continues as a new part) until it goes back up (restore). The settings
   * stay as they are. False when it can't (not live, reconnecting, already as light as it goes).
   */
  lighten(by: 'user' | 'auto' = 'user'): boolean {
    const from = this.profile;
    const next = from && lighterProfile(from);
    if (!this.canChangeMode() || !from || !next) return false;
    this.heavier.push(from);
    this.lightenedBy = by;
    this.changeMode(next, 'lighter', by);
    return true;
  }

  /**
   * Back up one mode, towards the settings (the computer has kept up for a while). Same pause
   * and new recording part as lightening. False when it can't (not lightened, not live).
   */
  restore(by: 'user' | 'auto' = 'user'): boolean {
    if (!this.canChangeMode() || this.heavier.length === 0) return false;
    const to = this.heavier.pop() as StreamProfile;
    // Back at the settings' own mode: resolve it from them again (as if never lightened).
    if (this.heavier.length === 0) this.lightenedBy = null;
    this.changeMode(this.heavier.length ? to : null, 'heavier', by, to);
    return true;
  }

  /** The creator switched "Lighten by itself" while live: it applies now, not next time. */
  setAutoLighten(on: boolean): void {
    if (this.recovery.autoLighten !== on) this.d.log.info('auto-lighten', { on });
    this.recovery.autoLighten = on;
    if (this.request) this.request.settings.autoLighten = on;
  }

  /** A mode change can't happen while starting, stopping or reconnecting. */
  private canChangeMode(): boolean {
    return (
      this.child !== null && this.status.state === 'live' && this.status.error !== 'reconnecting'
    );
  }

  /**
   * Restart the encoder at a new mode (null: the settings' own). The upload guard starts from
   * the new mode's bitrate; a recording goes on as a new part.
   */
  private changeMode(
    lighter: StreamProfile | null,
    direction: 'lighter' | 'heavier',
    by: 'user' | 'auto',
    to: StreamProfile | null = lighter,
  ): void {
    const name = (p: StreamProfile | null): string | null => (p ? `${p.height}p${p.fps}` : null);
    this.d.log.info(direction === 'lighter' ? 'stream lightened' : 'stream back up', {
      by,
      from: name(this.profile),
      to: name(to),
    });
    this.lighter = lighter;
    this.recovery.changed(Date.now(), direction);
    // A lighter mode starts no higher than what the upload was carrying (no break to find it
    // again); going back up starts afresh from that mode's own bitrate.
    const carried = this.guard?.current;
    this.guard =
      direction === 'lighter' && lighter && carried && this.want.stream
        ? new UploadGuard(lighter.videoKbps, floorFor(lighter.videoKbps, lighter.height), carried)
        : null;
    // GPU pipeline: the bitrate controller starts from the new mode's own rate (or, going
    // lighter, no higher than what the upload was carrying).
    this.abrTarget = 0;
    this.abrCarry = direction === 'lighter' && this.pipeline === 'gpu' ? this.abr.current : null;
    this.restarts = 0;
    if (this.want.record) this.part += 1;
    this.dropBacklog = true;
    void this.spawnEncoder();
  }

  /** Going lighter on the GPU pipeline: what the upload carried (the new mode starts no higher). */
  private abrCarry: number | null = null;

  /** Stop streaming and/or recording; with nothing left, the session ends. */
  stop(what: { stream?: boolean; record?: boolean } = { stream: true, record: true }): void {
    this.d.log.info('stop requested', {
      stream: what.stream ?? false,
      record: what.record ?? false,
    });
    const next = {
      stream: this.want.stream && !what.stream,
      record: this.want.record && !what.record,
    };
    // Already finishing (a second click while ffmpeg writes its files): nothing more to do.
    if (this.status.state === 'stopping') return;
    // Nothing to stop (a double click, or "stop recording" with no recording): no restart.
    if (next.stream === this.want.stream && next.record === this.want.record && this.child) return;
    this.want = next;
    if (this.want.stream || this.want.record) {
      // One of the two goes on: restart the encoder without the other (a new recording part).
      this.part += 1;
      void this.spawnEncoder();
      return;
    }
    const seq = ++this.seq;
    this.clearRestart();
    this.set({ state: 'stopping', streaming: false, recording: false }, true);
    this.endEncoder(() => {
      if (seq !== this.seq) return; // a new session started meanwhile: it owns the window now
      this.d.program.close();
      this.status = idle();
      this.post(true);
    });
  }

  /** Quitting: end the session and let ffmpeg finish the recording first. */
  shutdown(): Promise<void> {
    if (!this.child) {
      // A restart or reconnect may be pending, or a start in flight: none of them may launch now.
      this.want = { stream: false, record: false };
      this.seq++;
      this.clearRestart();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.want = { stream: false, record: false };
      this.seq++;
      this.clearRestart();
      this.endEncoder(resolve);
    });
  }

  /**
   * Start (or restart) ffmpeg for what's wanted now, in steps: end the last run, ask ffmpeg what
   * it can do, choose the mode, pipeline and bitrate, resolve where it goes and the recording
   * file, then launch it and feed it. A sequence number guards every await: a newer start
   * overtakes an older one, which then stops where it is.
   */
  private async spawnEncoder(): Promise<void> {
    const seq = ++this.seq;
    this.clearRestart();
    const req = this.request;
    if (!req) return;
    await this.endPreviousRun(seq);
    if (seq !== this.seq) return;

    const ffmpeg = findFfmpeg();
    if (!ffmpeg) return this.fail('noFfmpeg');
    // The engine asks ffmpeg once per binary (and again after a failed answer).
    const [encoders, protocols, aac, tls] = await Promise.all([
      probeEncoders(ffmpeg),
      probeProtocols(ffmpeg),
      probeAacEncoder(ffmpeg),
      tlsOptionsFor(ffmpeg),
    ]);
    if (seq !== this.seq) return;

    const s = req.settings;
    const encoder = pickEncoder(
      encoders.filter((e) => !this.brokenEncoders.has(e)),
      s.quality.encoder,
    );
    const profile = this.chooseProfile(s, encoder);
    const { width, height } = streamSize(profile.height);
    const fps = profile.fps;
    const gpu = await this.choosePipeline(seq, s, profile, width, height, fps);
    if (gpu === null) return;
    const videoKbps = this.startingBitrate(gpu, profile);

    const streams = await this.resolveOutputs(seq, req, ffmpeg, protocols);
    if (streams === null) return;
    this.trackConnections(streams);
    const record = this.recordingFile(s, streams.length);
    if (record === false) return;
    if (!gpu && !(await this.firstPicture(seq, width, height, fps))) return;

    const args = buildArgs({
      input: gpu ? 'flv' : 'raw',
      width,
      height,
      fps,
      videoKbps,
      audioKbps: profile.audioKbps,
      encoder,
      audioEncoder: aac,
      x264Preset: profile.x264Preset,
      // The advanced settings are for ffmpeg's encoders (the page's keeps its own low-delay ones).
      ...(s.outputMode === 'advanced' && !gpu ? { tuning: s.encoding } : {}),
      ...(tls ? { tls } : {}),
      streams,
      record,
    });
    this.targetKbps = videoKbps + profile.audioKbps;
    this.fileKbps = 0;
    this.d.log.info('starting encoder', {
      pipeline: this.pipeline,
      width,
      height,
      fps,
      kbps: videoKbps,
      encoder: gpu ? 'webcodecs' : encoder,
      ffmpeg,
      secure: hasGoodTls(ffmpeg),
      outputs: streams.length,
      recording: record !== null,
    });

    const child = this.launch(ffmpeg, args);
    this.feed(child, gpu, width, height, fps, videoKbps);
    this.startHealthLog(fps);
    const started = this.postStarted(profile, videoKbps, record, gpu, height, fps);
    this.watchChild(child, seq, started, encoder);
    this.watchStart();
  }

  /** End the run before this one (if any) and say a start is under way. */
  private async endPreviousRun(seq: number): Promise<void> {
    this.endDip('restart');
    // A run whose backlog is being dropped and that records nothing needn't finish its output.
    const quick = this.dropBacklog && !this.status.recording;
    this.dropBacklog = false;
    if (this.child) await new Promise<void>((r) => this.endEncoder(r, quick));
    if (seq !== this.seq) return;
    this.set(
      {
        state: 'starting',
        // Restarting to reconnect: still reconnecting until it's on air again.
        error: this.outageSince !== null ? 'reconnecting' : null,
        streaming: this.want.stream,
        recording: this.want.record,
      },
      true,
    );
  }

  /** The performance mode for this run: the lighter one Onda stepped down to, or the settings'. */
  private chooseProfile(
    s: SessionRequest['settings'],
    encoder: string,
  ): ReturnType<typeof resolvePerformance> {
    const profile =
      this.lighter ??
      resolvePerformance(s, {
        cores: cpus().length,
        memoryGB: totalmem() / 1024 ** 3,
        hardwareEncoder: encoder !== 'libx264',
      });
    this.profile = profile;
    return profile;
  }

  /**
   * GPU or CPU pipeline for this run (null: overtaken while asking the page).
   */
  private async choosePipeline(
    seq: number,
    s: SessionRequest['settings'],
    profile: ReturnType<typeof resolvePerformance>,
    width: number,
    height: number,
    fps: number,
  ): Promise<boolean | null> {
    // GPU pipeline when it can be (docs/engine.md): the picture stays on the GPU and the stream
    // page's hardware encoder encodes it; ffmpeg only packages and sends. The page is asked
    // first whether its encoder can do this size; otherwise the CPU pipeline (ffmpeg encodes).
    let gpu = this.gpuAllowed(s.quality.encoder, width, height, fps);
    if (gpu) {
      this.d.program.start({ width, height, fps, gpu: true });
      this.d.program.probe({ width, height, fps, kbps: profile.videoKbps });
      gpu = await this.gpuCapsFor(width, height, fps);
      if (seq !== this.seq) return null;
      if (!gpu) this.d.log.info('hardware encoder cannot do this size; encoding with ffmpeg');
    }
    this.pipeline = gpu ? 'gpu' : 'cpu';

    return gpu;
  }

  /** The video bitrate to start at: the ABR's (GPU) or the upload guard's (CPU) for a stream. */
  private startingBitrate(gpu: boolean, profile: ReturnType<typeof resolvePerformance>): number {
    // Keeping within the upload: on the GPU the encoder's bitrate changes on the fly (ABR);
    // on the CPU ffmpeg restarts lower (the upload guard). Never both.
    let videoKbps = profile.videoKbps;
    if (gpu) {
      this.guard = null;
      if (this.abrTarget !== profile.videoKbps) {
        this.abr.reset(profile.videoKbps, this.abrCarry ?? profile.videoKbps);
        this.abrTarget = profile.videoKbps;
        this.abrCarry = null;
      }
      if (this.want.stream) videoKbps = this.abr.current;
    } else {
      if (this.want.stream)
        this.guard ??= new UploadGuard(
          profile.videoKbps,
          floorFor(profile.videoKbps, profile.height),
        );
      if (this.want.stream && this.guard) videoKbps = this.guard.current;
    }

    return videoKbps;
  }

  /** Each channel's full address for this run (null: overtaken, or nothing to do). */
  private async resolveOutputs(
    seq: number,
    req: NonNullable<Session['request']>,
    ffmpeg: string,
    protocols: string[],
  ): Promise<string[] | null> {
    // Where it goes: each channel's full address (keys from the keychain), or why it can't.
    let streams: string[] = [];
    if (this.want.stream) {
      const destinations = req.destinations.map(toEngineDestination);
      // An ffmpeg that can't stream securely (a Mac build on SecureTransport stalls on RTMPS):
      // services with a standard (RTMP) address use it, so the stream still goes out.
      let alt: ReadonlySet<string> = this.altIngest;
      if (!hasGoodTls(ffmpeg)) {
        const plain = destinations.filter((x) => x.enabled && hasFallbackIngest(x.kind));
        if (plain.some((x) => !this.altIngest.has(x.id)))
          this.d.log.warn('this ffmpeg cannot stream securely; using standard RTMP addresses', {
            kinds: plain.map((x) => x.kind),
          });
        alt = new Set([...this.altIngest, ...plain.map((x) => x.id)]);
      }
      const resolved = await resolveDestinations({
        destinations,
        getKey: this.d.getKey,
        protocols,
        alt,
      });
      if (seq !== this.seq) return null;
      streams = resolved.urls;
      this.endpoints = streams.map(endpointOf).filter((e): e is Endpoint => e !== null);
      this.status.destinations = resolved.status;
      this.status.srt = protocols.includes('srt');
      if (streams.length === 0 && !this.want.record) {
        this.fail('noDestinations');
        return null;
      }
    } else {
      this.status.destinations = [];
    }
    return streams;
  }

  /** Which channel is which server, to tell which one answered (and which to check on a drop). */
  private trackConnections(streams: string[]): void {
    this.outputs = this.status.destinations
      .filter((x) => x.state === 'connecting')
      .map((x) => x.id);
    // This run's servers only (a disabled or deleted channel's mustn't decide a reconnect).
    this.endpointById = new Map();
    this.outputs.forEach((id, i) => {
      const e = streams[i] ? endpointOf(streams[i]) : null;
      if (e) this.endpointById.set(id, e);
    });
    this.answered = new Set();
    this.connections = 0;
    this.addressesById = new Map();
    for (const id of this.outputs) {
      const e = this.endpointById.get(id);
      if (!e) continue;
      const known = new Set([e.host]);
      this.addressesById.set(id, known);
      // Best effort, alongside ffmpeg's own lookup (same resolver): to tell which channel's
      // server answered when there are several. Without it, the count still decides.
      lookup(e.host, { all: true })
        .then((list) => list.forEach((a) => known.add(a.address)))
        .catch(() => undefined);
    }
  }

  /** This run's recording file (null: not recording; false: it can't, and nothing else runs). */
  private recordingFile(s: SessionRequest['settings'], streams: number): string | null | false {
    let record: string | null = null;
    if (this.want.record) {
      try {
        const dir = recordingFolder(s.recording.folder, this.d.videosDir, join);
        mkdirSync(dir, { recursive: true });
        record = freeName(join(dir, recordingName(new Date(), this.part)));
      } catch (err) {
        this.d.log.warn('recording folder unusable', {
          reason: err instanceof Error ? err.message : 'unknown',
        });
        if (streams === 0) {
          this.fail('recordFolder');
          return false;
        }
      }
    }

    return record;
  }

  /** CPU pipeline: the stream window at the stream's size, and its first picture (false: overtaken). */
  private async firstPicture(
    seq: number,
    width: number,
    height: number,
    fps: number,
  ): Promise<boolean> {
    // The stream window at the stream's size (reopened if it was painting for the GPU); wait
    // for its first picture.
    this.d.program.start({ width, height, fps, gpu: false });
    const t0 = Date.now();
    while (!this.d.program.frame && Date.now() - t0 < FIRST_FRAME_MS) {
      this.d.program.repaint();
      await new Promise((r) => setTimeout(r, 100));
      if (seq !== this.seq) return false;
    }
    return true;
  }

  /** Spawn ffmpeg, above normal priority where the system allows it. */
  private launch(ffmpeg: string, args: string[]): ChildProcess {
    noteActivity('spawn ffmpeg');
    this.progressAt = 0;
    const child = spawn(ffmpeg, args, {
      stdio: ['pipe', 'ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.child = child;
    this.tail = [];
    // The encoder comes first: a busy app or browser never starves it (Windows allows this
    // without admin; macOS needs root to raise priority, so there it stays at normal).
    try {
      if (child.pid) setPriority(child.pid, osConstants.priority.PRIORITY_ABOVE_NORMAL);
    } catch {
      // not allowed here: it runs at normal priority
    }
    return child;
  }

  /** Feed ffmpeg: the page's encoded frames (GPU) or raw paints on the clock (CPU), and the sound. */
  private feed(
    child: ChildProcess,
    gpu: boolean,
    width: number,
    height: number,
    fps: number,
    videoKbps: number,
  ): void {
    const video = child.stdin;
    const sound = child.stdio[3] as Writable | null;
    video?.on('error', () => undefined); // EPIPE when ffmpeg goes: its exit is handled below
    sound?.on('error', () => undefined);

    const audio = new AudioClock(() => sound);
    this.audio = audio;
    if (gpu) {
      // The page encodes from now; picture and sound start together on its first frame
      // (writeVideo), so its sound is dropped until then.
      this.flv.reset();
      this.encodeLive = false;
      this.pageEncoded = 0;
      this.pageDropped = 0;
      this.rateAt = 0;
      this.rateBytes = 0;
      this.sound.start(Date.now());
      this.d.program.onPcm((chunk) => {
        if (!this.encodeLive) return;
        audio.write(chunk);
        this.sound.hear(pcmPeak(chunk), Date.now());
      });
      this.d.program.encode({ width, height, fps, kbps: videoKbps } satisfies EncodeConfig);
    } else {
      const frameBytes = width * height * 4;
      const black = Buffer.alloc(frameBytes);
      this.sound.start(Date.now());
      this.d.program.onPcm((chunk) => {
        audio.write(chunk);
        this.sound.hear(pcmPeak(chunk), Date.now());
      });
      const pump = new FramePump(fps, {
        write: () => {
          if (!video?.writable || video.writableLength > frameBytes * 3) return false;
          const f = this.d.program.frame;
          video.write(f && f.data.length === frameBytes ? f.data : black);
          return true;
        },
        afterTick: () => audio.topUp(),
      });
      this.pump = pump;
      audio.begin();
      pump.begin();
    }
  }

  /** The run is under way: reset its counters and post its status. Returns when it started. */
  private postStarted(
    profile: ReturnType<typeof resolvePerformance>,
    videoKbps: number,
    record: string | null,
    gpu: boolean,
    height: number,
    fps: number,
  ): number {
    const started = Date.now();
    this.encoderStarted = started;
    this.droppedUpload = 0;
    this.guard?.restarted(started);
    this.recovery.restarted();
    const back = this.heavier.at(-1);
    this.set(
      {
        recordingPath: record,
        pipeline: this.pipeline,
        delayMs: null,
        adaptedKbps: videoKbps < profile.videoKbps ? videoKbps : null,
        advice: gpu
          ? this.status.advice === 'upload'
            ? 'upload'
            : null
          : this.guard?.atFloor && this.guard.lowered
            ? 'upload'
            : null,
        height,
        frameRate: fps,
        lightened: this.lightenedBy,
        canLighten: lighterProfile(profile) !== null,
        easeOff: this.recovery.easeOff,
        canRestore: this.recovery.offering,
        restoreTo: back ? { height: back.height, fps: back.fps } : null,
      },
      true,
    );

    return started;
  }

  /** ffmpeg's log lines, and its end (or never starting at all). */
  private watchChild(child: ChildProcess, seq: number, started: number, encoder: string): void {
    if (child.stderr) {
      createInterface({ input: child.stderr }).on('line', (raw) => this.onLine(raw, seq));
    }
    child.on('exit', (code, signal) => this.onExit(seq, started, code, signal, encoder));
    // ffmpeg couldn't be started at all (not executable, blocked): like it stopping. Node then
    // emits no 'exit', so without this the session would wait at "starting" forever.
    child.on('error', (err) => {
      this.d.log.error('encoder could not run', { error: String(err) });
      if (child.pid === undefined) this.onExit(seq, started, null, null, encoder);
    });
  }

  /** Can this stream use the GPU pipeline? (engine/pipeline.ts) */
  private gpuAllowed(encoder: string, width: number, height: number, fps: number): boolean {
    return gpuPossible({
      sharedTextures: sharedTexturesAvailable(),
      broken: this.gpuBroken,
      forceCpu: process.env.ONDA_STREAM_PIPELINE === 'cpu',
      encoder,
      hardware: this.gpuCaps.get(capsKey(width, height, fps)),
    });
  }

  /** Wait (briefly) to hear whether the hardware encoder can do this size. */
  private async gpuCapsFor(width: number, height: number, fps: number): Promise<boolean> {
    const key = capsKey(width, height, fps);
    if (!this.gpuCaps.has(key))
      await new Promise<void>((resolve) => {
        const waiter = (): void => {
          clearTimeout(t);
          resolve();
        };
        const t = setTimeout(() => {
          // No answer: take it as "no" for this size, so later restarts don't wait again (and
          // reopen the window twice), and drop the waiter.
          if (!this.gpuCaps.has(key)) this.gpuCaps.set(key, false);
          this.capsWaiters = this.capsWaiters.filter((w) => w !== waiter);
          resolve();
        }, CAPS_TIMEOUT_MS);
        this.capsWaiters.push(waiter);
      });
    return this.gpuCaps.get(key) === true;
  }

  private onEncoderReport(r: EncoderReport): void {
    if (r.type === 'caps') {
      const key = capsKey(r.width, r.height, r.fps);
      this.gpuCaps.set(key, r.hardware);
      this.d.log.info('hardware encoder', { size: key, hardware: r.hardware });
      for (const w of this.capsWaiters.splice(0)) w();
      return;
    }
    if (r.type === 'stats') {
      this.pageEncoded = r.encoded;
      this.pageDropped = r.dropped;
      this.encodeMs = r.encodeMs;
      return;
    }
    this.d.log.warn('hardware encoder failed; carrying on with ffmpeg encoding', {
      message: r.message,
    });
    this.gpuBroken = true;
    if (this.pipeline === 'gpu' && this.child) {
      // Now on the CPU pipeline (the window reopens for it): a recording goes on as a new part.
      if (this.want.record) this.part += 1;
      this.dropBacklog = true;
      void this.spawnEncoder();
    }
  }

  /** GPU pipeline: an encoded frame from the page, on into ffmpeg (engine/flvFeed.ts). */
  private writeVideo(f: EncodedFrame): void {
    const stdin = this.child?.stdin;
    if (this.pipeline !== 'gpu' || !stdin?.writable) return;
    const step = this.flv.push(f, stdin.writableLength);
    if (step.askKey) {
      this.d.program.encode({ keyframe: true });
      this.d.program.repaint();
    }
    if (step.first && !this.encodeLive) {
      // The first picture is out: the sound starts with it, on the same clock.
      this.encodeLive = true;
      this.audio?.begin();
      if (this.audioTimer) clearInterval(this.audioTimer);
      const audio = this.audio;
      this.audioTimer = setInterval(() => audio?.topUp(), AUDIO_TICK_MS);
    }
    if (step.write) stdin.write(step.write);
  }

  /** Frames encoded and frames late, from whichever pipeline is running. */
  private frameCounts(): { sent: number; dropped: number; behind: number } {
    if (this.pipeline === 'gpu')
      return { sent: this.pageEncoded, dropped: this.pageDropped, behind: 0 };
    return {
      sent: this.pump?.framesSent ?? 0,
      dropped: this.pump?.dropped ?? 0,
      behind: this.pump?.behind ?? 0,
    };
  }

  /**
   * Stop feeding ffmpeg: the frame pump or the page's encoder (the next start is a fresh stream
   * from a keyframe), and the sound's clock.
   */
  private stopFeeding(): void {
    this.pump?.stop();
    this.pump = null;
    if (this.audioTimer) clearInterval(this.audioTimer);
    this.audioTimer = null;
    if (this.pipeline === 'gpu') this.d.program.encode(null);
    this.encodeLive = false;
    this.d.program.onPcm(null);
    // A run that ends before it has been up for ON_AIR_MS was never on air.
    if (this.confirmTimer) clearTimeout(this.confirmTimer);
    this.confirmTimer = null;
  }

  /**
   * A first start (not yet live this session) that sends nothing for a while is stuck: try the
   * services' other addresses now, once, instead of waiting for ffmpeg to time out.
   */
  private watchStart(): void {
    // Once per first start: restarts within it (backoff) don't move the deadline.
    if (this.stuckTimer || !this.want.stream || this.everLive) return;
    this.stuckTimer = setTimeout(() => {
      this.stuckTimer = null;
      // Live already (not yet 10 s, so not "on air"): a working stream is not stuck.
      if (this.everLive || !this.want.stream || this.status.state !== 'starting') return;
      this.d.log.warn('stream sent nothing after starting; trying the other address', {
        seconds: STUCK_START_MS / 1000,
      });
      if (this.switchToFallbackIngest()) {
        if (this.want.record) this.part += 1;
        void this.spawnEncoder();
      }
    }, STUCK_START_MS);
  }

  /** Switch channels that have a second address to it (once each); false: none left. */
  private switchToFallbackIngest(): boolean {
    const switching = (this.request?.destinations ?? [])
      .map(toEngineDestination)
      .filter((x) => x.enabled && hasFallbackIngest(x.kind) && !this.altIngest.has(x.id));
    if (!switching.length) return false;
    for (const x of switching) this.altIngest.add(x.id);
    this.d.log.warn('channel could not connect; trying its other address', {
      ids: switching.map((x) => x.id),
    });
    return true;
  }

  private onLine(raw: string, seq: number): void {
    if (seq !== this.seq) return;
    const { level, text } = splitLevel(raw);
    const line = redactKeys(text);
    const connected = parseConnected(line);
    if (connected) return this.onConnected(connected);
    // ffmpeg runs at verbose only for that line: the rest of verbose is noise.
    if (level === 'verbose' || level === 'debug' || level === 'trace') return;
    const p = parseProgress(line);
    if (p) {
      this.progressAt = performance.now();
      const live = this.status.state === 'starting' && p.time > 1 && this.serverAnswered();
      // Back after a drop or a catch-up restart: the timer keeps counting from the first time.
      const since =
        this.everLive && this.status.since ? this.status.since : new Date().toISOString();
      if (live) {
        this.droppedAtLive = this.frameCounts().dropped;
        if (this.want.stream) this.onAir(seq);
      }
      const gpu = this.pipeline === 'gpu';
      // How far behind live the stream leaves this computer: real time (the sound's clock)
      // against the time ffmpeg has got out (an upload that can't keep up makes it grow), plus,
      // on the GPU, what comes before ffmpeg: a frame's wait for its turn and the encoder's time.
      const delayMs = this.audio?.started
        ? Math.max(0, Math.round(this.audio.elapsedMs() - p.time * 1000)) +
          (gpu ? Math.round(1000 / (p.fps || 30)) + this.encodeMs : 0)
        : null;
      // GPU: ffmpeg gives no bitrate when it sends to several places: count the video bytes.
      const at = performance.now();
      const sentKbps =
        gpu && this.rateAt
          ? Math.round(((this.flv.bytes - this.rateBytes) * 8) / (at - this.rateAt))
          : 0;
      if (gpu) {
        this.rateAt = at;
        this.rateBytes = this.flv.bytes;
      }
      if (delayMs !== null && this.status.state === 'live' && this.want.stream) {
        this.logDip(this.dips.next(delayMs, Date.now()));
        if (gpu) this.adaptBitrate(delayMs, sentKbps, at);
        else this.keepUp(delayMs);
      }
      const measured = p.kbps || (gpu && sentKbps ? sentKbps + (this.profile?.audioKbps ?? 0) : 0);
      this.set(
        {
          delayMs,
          fps: p.fps,
          // ffmpeg says "N/A" when tee'ing or writing MP4: the bytes sent (GPU), the recording's
          // growth, else the target.
          kbps: measured || this.fileKbps || (this.want.stream ? this.targetKbps : 0),
          kbpsSource: measured || this.fileKbps ? 'measured' : 'target',
          speed: p.speed,
          dropped: Math.max(0, this.frameCounts().dropped - this.droppedAtLive),
          droppedUpload: this.droppedUpload,
          ...(live
            ? {
                state: 'live',
                since,
                destinations: this.status.destinations.map((x) =>
                  x.state === 'connecting' && this.reached(x.id)
                    ? { ...x, state: 'ok' as const }
                    : x,
                ),
              }
            : {}),
        },
        live,
      );
      return;
    }
    // One channel failed; the others (and the recording) carry on.
    const slave = /Slave muxer #(\d+) failed/i.exec(line);
    if (slave) {
      const id = this.outputs[Number(slave[1])];
      const reason = destinationFailure(line, this.tail);
      this.d.log.warn('destination failed', { id, reason });
      if (id) {
        // Live before, and the connection went: reconnect it quietly.
        if (this.want.stream && this.everLive) {
          this.down.add(id);
          this.reconnectLater();
        } else {
          this.set(
            {
              destinations: this.status.destinations.map((x) =>
                x.id === id ? { ...x, state: 'failed' as const, reason } : x,
              ),
            },
            true,
          );
        }
      }
    }
    this.tail.push(line);
    if (this.tail.length > 40) this.tail.shift();
  }

  /** One line per upload dip: its shape and how it ended (to tune the guard on real networks). */
  private logDip(dip: DipSummary | null): void {
    if (dip)
      this.d.log.info('upload dip', {
        ...dip,
        kbps: this.pipeline === 'gpu' ? this.abr.current : (this.guard?.current ?? null),
      });
  }

  /**
   * GPU pipeline: keep the stream within what the upload carries by changing the hardware
   * encoder's bitrate on the fly (no restart, no gap). A backlog that built up anyway is thrown
   * away by restarting, if the servers answer (catchUp).
   */
  private adaptBitrate(delayMs: number, sentKbps: number, at: number): void {
    if (process.env.ONDA_ABR === '0') return; // measurements: the stream as it was without it
    const action = this.abr.next({ delayMs, sentKbps, at });
    this.adviseOnUpload(at);
    if (!action) return;
    if (action.kind === 'reconnect') {
      this.d.log.warn('stream fell behind; restarting to catch up', {
        delayMs,
        kbps: this.abr.current,
      });
      this.abr.reconnected(at);
      this.endDip('catchUp');
      void this.catchUp();
      return;
    }
    if (action.reason === 'congested') this.endDip('lower');
    this.d.log.info('bitrate', { kbps: action.kbps, reason: action.reason, delayMs, sentKbps });
    this.d.program.encode({ bitrate: action.kbps });
    const full = this.profile?.videoKbps ?? action.kbps;
    this.targetKbps = action.kbps + (this.profile?.audioKbps ?? 0);
    this.set({ adaptedKbps: action.kbps < full ? action.kbps : null }, true);
  }

  /** GPU pipeline: the upload has held the bitrate far under the target: say so. */
  private adviseOnUpload(at: number): void {
    const starved = this.abr.starved(at);
    if (starved && !this.status.advice) {
      this.d.log.warn('upload too slow for this picture size', { kbps: this.abr.current });
      this.set({ advice: 'upload' }, true);
    } else if (!starved && this.status.advice === 'upload') this.set({ advice: null }, true);
  }

  private endDip(end: DipEnd): void {
    this.logDip(this.dips.end(end, Date.now()));
  }

  /** The upload guard's answer to the delay: restart lower, or to throw a backlog away. */
  private keepUp(delayMs: number): void {
    const action = this.guard?.next(delayMs, Date.now());
    if (!action) return;
    this.endDip(action.kind);
    this.d.log.warn('stream falling behind its upload', {
      delayMs,
      action: action.kind,
      kbps: this.guard?.current,
    });
    void this.catchUp();
  }

  /**
   * Restart to drop the backlog (at the guard's bitrate), if the servers answer. If they don't,
   * the network is down rather than slow: restarting would only split the recording, so the
   * stalled output is left to fail and restart by itself.
   */
  private async catchUp(): Promise<void> {
    const seq = this.seq;
    const reachable = this.endpoints.length > 0 && (await anyReachable(this.endpoints));
    if (seq !== this.seq || !this.want.stream) return;
    if (!reachable) {
      this.d.log.warn('servers not answering; waiting for the network');
      return;
    }
    this.part++;
    this.dropBacklog = true;
    void this.spawnEncoder();
  }

  private onExit(
    seq: number,
    started: number,
    code: number | null,
    signal: string | null,
    encoder: string,
  ): void {
    if (seq !== this.seq) return; // an older run (its successor is already going)
    this.stopHealthLog();
    this.stopFeeding();
    this.child = null;
    if (!this.want.stream && !this.want.record) return;
    this.d.log.warn('encoder stopped', {
      code,
      signal,
      last: this.tail.slice(-3).join(' | '),
    });
    const quick = Date.now() - started < QUICK_EXIT_MS;
    // A hardware encoder that fails at once (ffmpeg encoding): drop it and use another.
    if (
      quick &&
      this.pipeline === 'cpu' &&
      encoder !== 'libx264' &&
      encoderFailed(this.tail, encoder)
    ) {
      this.d.log.warn('encoder failed at once; using another', { encoder });
      this.brokenEncoders.add(encoder);
      void this.spawnEncoder();
      return;
    }
    // It had been live and the connection went (an outage): keep trying, quietly, for a while.
    if (this.want.stream && this.everLive) return this.reconnectLater();
    // It stopped at once because a channel couldn't connect (with no recording, nothing else
    // keeps it going): try that service's other address once, then say why and stop, instead of
    // retrying forever.
    if (quick && this.want.stream && !this.want.record && connectFailed(this.tail)) {
      if (this.switchToFallbackIngest()) {
        void this.spawnEncoder();
        return;
      }
      const reason = destinationFailure(this.tail.at(-1) ?? '', this.tail.slice(-12));
      this.set({
        destinations: this.status.destinations.map((x) => ({
          ...x,
          state: 'failed' as const,
          reason,
        })),
      });
      return this.fail('destinationFailed');
    }
    // Otherwise try again, with backoff (a recording continues as a new part).
    if (Date.now() - started > STEADY_MS) this.restarts = 0;
    if (this.restarts >= MAX_RESTARTS) return this.fail('encoderStopped');
    const wait = BACKOFF_MS[Math.min(this.restarts, BACKOFF_MS.length - 1)] ?? 30_000;
    this.restarts++;
    this.part++;
    this.set({ state: 'starting' }, true);
    this.restartTimer = setTimeout(() => void this.spawnEncoder(), wait);
  }

  /** Close ffmpeg's inputs so it finishes its files; kill it if it doesn't. */
  private endEncoder(done: () => void, quick = false): void {
    this.stopHealthLog();
    this.stopFeeding();
    const child = this.child;
    this.child = null;
    if (!child || child.exitCode !== null) {
      done();
      return;
    }
    const kill = setTimeout(() => child.kill('SIGKILL'), quick ? QUICK_STOP_MS : STOP_GRACE_MS);
    child.once('exit', () => {
      clearTimeout(kill);
      done();
    });
    child.stdin?.end();
    (child.stdio[3] as Writable | null)?.end();
  }

  private fail(error: string): void {
    this.d.log.warn('session stopped', { error });
    this.want = { stream: false, record: false };
    const seq = ++this.seq;
    this.clearRestart();
    this.endEncoder(() => {
      if (seq === this.seq) this.d.program.close(); // unless a new session has started since
    });
    this.status = { ...idle(), error, destinations: this.status.destinations };
    this.post(true);
  }

  /** Every 10 s: is the picture keeping up with the clock, and the sound? (docs/engine.md) */
  private startHealthLog(fps: number): void {
    if (this.healthTimer) clearInterval(this.healthTimer);
    this.paints = 0;
    this.d.program.onPaint(() => this.paints++);
    this.loopDelay?.disable();
    this.loopDelay = monitorEventLoopDelay({ resolution: 10 });
    this.loopDelay.enable();
    this.startSampling();
    this.healthTimer = setInterval(() => {
      if (!this.child) return;
      const frames = this.frameCounts();
      const gpu = this.pipeline === 'gpu';
      this.d.log.info('stream health', {
        pipeline: this.pipeline,
        state: this.status.state,
        fps: this.status.fps,
        speed: this.status.speed,
        windowFps: Math.round((this.paints / HEALTH_LOG_MS) * 10_000) / 10,
        paint: this.d.program.takePaintStats(),
        delayMs: this.status.delayMs,
        kbps: gpu ? this.abr.current : (this.guard?.current ?? null),
        framesBehind: frames.behind,
        lateFrames: frames.dropped,
        ...(gpu
          ? {
              encoded: frames.sent,
              encodeMs: this.encodeMs,
              backlogS:
                Math.round(this.flv.waiting(this.child.stdin?.writableLength ?? 0) * 100) / 100,
              skips: this.flv.skips,
              textures: this.d.program.relay.stats.toEncoder,
            }
          : {}),
        targetFps: fps,
        loopMaxMs: Math.round((this.loopDelay?.max ?? 0) / 1e6),
        loopP99Ms: Math.round((this.loopDelay?.percentile(99) ?? 0) / 1e6),
        ...this.audio?.report(),
        peakDb: this.sound.takePeakDb(),
      });
      this.loopDelay?.reset();
      this.paints = 0;
    }, HEALTH_LOG_MS);
  }

  /**
   * Every 2 s: the encoder's speed and the frames it couldn't take. Struggling for 15 s (and
   * not because of the upload, which the bitrate guard handles) → advise a lighter mode.
   */
  private startSampling(): void {
    if (this.sampleTimer) clearInterval(this.sampleTimer);
    this.samples = [];
    let sent = this.frameCounts().sent;
    let dropped = this.frameCounts().dropped;
    let fileBytes = 0;
    this.sampleTimer = setInterval(() => {
      // The recording's growth is its real bitrate (only when it's the only output: a stream's
      // own rate can differ, and it isn't measurable here).
      const path = this.status.recordingPath;
      if (path && !this.want.stream) {
        try {
          const size = statSync(path).size;
          if (fileBytes > 0 && size >= fileBytes)
            this.fileKbps = Math.round(((size - fileBytes) * 8) / HEALTH_SAMPLE_MS);
          fileBytes = size;
        } catch {
          // not written yet
        }
      } else this.fileKbps = 0;
      if (!this.child || this.status.state !== 'live') return;
      this.checkSound();
      const pump = this.frameCounts();
      const late = pump.dropped - dropped;
      // Late because the upload stalled, or while starting: not the computer's doing.
      const blocked =
        this.progressAt > 0 && performance.now() - this.progressAt > PROGRESS_STALE_MS;
      const stalled = blocked || (this.status.delayMs ?? 0) > UPLOAD_LATE_MS;
      if (stalled) this.droppedUpload += late;
      const counts = !stalled && Date.now() - this.encoderStarted >= WARM_UP_MS;
      this.samples.push({
        speed: this.status.speed,
        sent: pump.sent - sent,
        dropped: counts ? late : 0,
      });
      if (this.samples.length > RESTORE_SAMPLES) this.samples.shift();
      sent = pump.sent;
      dropped = pump.dropped;
      const uploadBound =
        this.status.adaptedKbps !== null || (this.status.delayMs ?? 0) > BEHIND_MS;
      const action = this.recovery.next(this.samples, {
        now: Date.now(),
        uploadBound,
        canLighten: this.status.canLighten ?? false,
        lightened: this.heavier.length,
      });
      switch (action) {
        case 'advise':
          this.d.log.warn('computer struggling to encode', {
            speed: this.status.speed,
            lateFrames: pump.dropped,
          });
          this.set({ advice: 'computer', easeOff: true, canRestore: false }, true);
          break;
        case 'clear':
          this.d.log.info('computer keeping up again', { easeOff: this.recovery.easeOff });
          this.set(
            {
              // Only the computer's warning (an upload one stays until the upload recovers).
              advice: this.status.advice === 'computer' ? null : this.status.advice,
              easeOff: this.recovery.easeOff,
            },
            true,
          );
          break;
        case 'lighten':
          this.lighten('auto');
          break;
        case 'restore':
          this.restore('auto');
          break;
        case 'offerRestore':
          this.set({ canRestore: true }, true);
          break;
        case null:
          break;
      }
    }, HEALTH_SAMPLE_MS);
  }

  private stopHealthLog(): void {
    if (this.healthTimer) clearInterval(this.healthTimer);
    this.healthTimer = null;
    this.loopDelay?.disable();
    this.loopDelay = null;
    if (this.sampleTimer) clearInterval(this.sampleTimer);
    this.sampleTimer = null;
    this.d.program.onPaint(null);
  }

  private clearRestart(): void {
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = null;
    this.reconnecting = false;
  }

  /**
   * Has anything reached a server? Recording only, or a direct link (SRT/UDP: nothing answers
   * to confirm), counts at once; a stream service once ffmpeg has connected to one.
   */
  private serverAnswered(): boolean {
    if (!this.want.stream) return true;
    return this.outputs.some((id) => !this.endpointById.has(id)) || this.connections > 0;
  }

  /** This channel's server answered (or it has none that can: a direct link). */
  private reached(id: string): boolean {
    if (!this.endpointById.has(id) || this.answered.has(id)) return true;
    // As many connections as stream servers: all of them answered, whichever is which.
    const servers = this.outputs.filter((x) => this.endpointById.has(x)).length;
    return this.connections >= servers;
  }

  /** ffmpeg connected to a stream server: that channel is getting through. */
  private onConnected(c: { host: string; port: number }): void {
    this.connections += 1;
    const id = this.outputs.find(
      (x) =>
        !this.answered.has(x) &&
        this.endpointById.get(x)?.port === c.port &&
        !!this.addressesById.get(x)?.has(c.host),
    );
    if (id) this.answered.add(id);
    this.d.log.info('server answered', { channel: id ?? null, port: c.port });
    // Already live (another channel answered first): this one is through now too.
    if (this.status.state !== 'live') return;
    if (this.down.size > 0) this.endOutageIfThrough();
    this.set(
      {
        destinations: this.status.destinations.map((x) =>
          x.state === 'connecting' && this.outputs.includes(x.id) && this.reached(x.id)
            ? { ...x, state: 'ok' as const }
            : x,
        ),
      },
      true,
    );
  }

  /** On air (first time, or back after a drop). */
  private onAir(seq: number): void {
    // The first time, it counts as on air only once it has stayed up a while (ffmpeg's clock
    // runs through the output queue even when a server never answers).
    if (!this.everLive && !this.confirmTimer)
      this.confirmTimer = setTimeout(() => {
        this.confirmTimer = null;
        if (seq !== this.seq || !this.child || this.status.state !== 'live') return;
        this.everLive = true;
        if (this.stuckTimer) clearTimeout(this.stuckTimer);
        this.stuckTimer = null;
        this.d.log.info('on air');
      }, ON_AIR_MS);
    this.endOutageIfThrough();
  }

  /**
   * The dropped channels are through again: they show as such at once, but the outage (its
   * clock and its growing waits) ends only once they've stayed up for ON_AIR_MS. A server that
   * accepts the connection and then refuses the stream (an ended Facebook video, a key in use)
   * would otherwise restart the encoder every few seconds forever, each restart wiping the
   * outage so it never gives up.
   */
  private endOutageIfThrough(): void {
    for (const id of [...this.down]) if (this.reached(id)) this.down.delete(id);
    if (this.down.size > 0 && this.child) return;
    if (this.status.error === 'reconnecting') this.status.error = null;
    if (this.outageSince === null || (this.backTimer && this.backSeq === this.seq)) return;
    if (this.backTimer) clearTimeout(this.backTimer); // from an earlier run
    const seq = (this.backSeq = this.seq);
    this.backTimer = setTimeout(() => {
      this.backTimer = null;
      if (seq !== this.seq || !this.child || this.status.state !== 'live' || this.down.size > 0)
        return;
      if (this.outageSince !== null)
        this.d.log.info('stream reconnected', {
          afterSeconds: Math.round((Date.now() - this.outageSince) / 1000),
        });
      this.outageSince = null;
      this.checks = 0;
      this.reconnectTries = 0;
    }, ON_AIR_MS);
  }

  /**
   * The stream dropped after it had been live (a network blip, a router restart): stay on and
   * try again, quietly, for a while, instead of ending it. Before each restart it checks that
   * the dropped channels' servers answer, so nothing restarts while the internet is still down
   * (a recording, or a channel that's still fine, carries on untouched meanwhile).
   */
  private reconnectLater(): void {
    if (this.reconnecting) return;
    const now = Date.now();
    const first = this.outageSince === null;
    if (first) {
      this.outageSince = now;
      this.checks = 0;
      this.reconnectTries = 0;
    }
    if (now - (this.outageSince ?? now) > RECONNECT_WINDOW_MS) return this.giveUpReconnecting();
    const steps = this.reconnectTries > 0 ? RECONNECT_TRY_MS : RECONNECT_CHECK_MS;
    const n = this.reconnectTries > 0 ? this.reconnectTries - 1 : this.checks++;
    const wait = steps[Math.min(n, steps.length - 1)] ?? 5_000;
    const encoding = this.child !== null;
    this.set(
      {
        ...(encoding ? {} : { state: 'starting' as const }),
        error: 'reconnecting',
        // The dropped ones show as reconnecting (all of them if the encoder stopped).
        destinations: this.status.destinations.map((x) =>
          !encoding || this.down.has(x.id) ? { ...x, state: 'connecting' as const } : x,
        ),
      },
      true,
    );
    if (first) this.d.log.warn('stream dropped; reconnecting', { down: this.down.size });
    this.reconnecting = true;
    const seq = this.seq;
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      void this.tryReconnect(seq);
    }, wait);
  }

  /** One attempt: check the network, then (if it's back) restart the encoder. */
  private async tryReconnect(seq: number): Promise<void> {
    const current = (): boolean => seq === this.seq && this.want.stream;
    if (!current()) {
      this.reconnecting = false;
      return;
    }
    // Only the dropped channels (one that's still streaming answers anyway); with the encoder
    // gone, all of them.
    const ids = this.child ? [...this.down] : [...this.endpointById.keys()];
    const endpoints = ids
      .map((id) => this.endpointById.get(id))
      .filter((e): e is Endpoint => e !== undefined);
    const back = endpoints.length === 0 || (await anyReachable(endpoints));
    if (!current()) {
      this.reconnecting = false;
      return;
    }
    this.reconnecting = false;
    if (!back) return this.reconnectLater(); // still offline: no restart, no new recording part
    this.reconnectTries += 1;
    this.part += 1;
    void this.spawnEncoder();
  }

  /**
   * Reconnecting went on too long. The channels that couldn't come back are marked failed;
   * whatever is still going (a recording, another channel) carries on. With nothing left, the
   * session ends.
   */
  private giveUpReconnecting(): void {
    this.d.log.warn('stream could not reconnect; giving up', {
      minutes: RECONNECT_WINDOW_MS / 60_000,
    });
    this.outageSince = null;
    this.reconnectTries = 0;
    const encoding = this.child !== null;
    const otherLive =
      encoding && this.status.destinations.some((x) => !this.down.has(x.id) && x.state === 'ok');
    if (encoding && (this.want.record || otherLive)) {
      if (!otherLive) this.want.stream = false;
      this.set(
        {
          error: 'reconnectFailed',
          streaming: otherLive,
          destinations: this.status.destinations.map((x) =>
            this.down.has(x.id) ? { ...x, state: 'failed' as const } : x,
          ),
        },
        true,
      );
      return;
    }
    this.fail('reconnectFailed');
  }

  /** Live with no sound for 15 s: say so (and when it's back). */
  private checkSound(): void {
    const silent = this.sound.silent(Date.now());
    if (silent === this.status.silent) return;
    if (silent) this.d.log.warn('stream has no sound', { forS: 15 });
    else this.d.log.info('stream sound is back');
    this.set({ silent }, true);
  }

  private set(patch: Partial<StreamStatus>, now = false): void {
    this.status = { ...this.status, ...patch };
    this.post(now);
  }

  /** Status out at most every 500 ms (state changes at once). */
  private post(now: boolean): void {
    const due = this.lastPost + 500 - Date.now();
    if (now || due <= 0) {
      if (this.postTimer) clearTimeout(this.postTimer);
      this.postTimer = null;
      this.lastPost = Date.now();
      this.d.post(this.status);
      return;
    }
    this.postTimer ??= setTimeout(() => {
      this.postTimer = null;
      this.lastPost = Date.now();
      this.d.post(this.status);
    }, due);
  }
}
