import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { constants as osConstants, cpus, setPriority, totalmem } from 'node:os';
import { join } from 'node:path';
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';
import { createInterface } from 'node:readline';
import type { Writable } from 'node:stream';
import { AudioClock } from '../engine/audioClock';
import { resolveDestinations } from '../engine/destinations';
import {
  findFfmpeg,
  probeAacEncoder,
  probeEncoders,
  probeProtocols,
  tlsOptionsFor,
} from '../engine/ffmpeg';
import {
  buildArgs,
  destinationFailure,
  freeName,
  parseProgress,
  pickEncoder,
  recordingName,
  redactKeys,
} from '../engine/ffmpegArgs';
import { FramePump } from '../engine/framePump';
import { DipTrace, type DipEnd, type DipSummary } from '../engine/dipTrace';
import type { HealthSample } from '../engine/health';
import { Recovery, RESTORE_SAMPLES } from '../engine/recovery';
import { anyReachable, endpointOf, type Endpoint } from '../engine/reachability';
import { floorFor, UploadGuard } from '../engine/uploadGuard';
import type { Logger } from '../engine/logger';
import {
  lighterProfile,
  resolvePerformance,
  streamSize,
  type StreamProfile,
} from '../engine/performance';
import type { StreamSettings, StreamStatus } from '../engine/types';
import type { ProgramWindow } from './programWindow';
import { recordingFolder, toEngineDestination, type SessionDestination } from './sessionPlan';
import { noteActivity } from './stallWatch';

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
/** One "stream health" line in the log this often while encoding. */
const HEALTH_LOG_MS = 10_000;
/** Wait at most this long for the stream window's first frame. */
const FIRST_FRAME_MS = 4000;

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
  private probes: Promise<{
    encoders: string[];
    protocols: string[];
    aac: 'aac' | 'aac_at';
  }> | null = null;

  constructor(private readonly d: SessionDeps) {}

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
    // A new session (nothing running): forget the last one's outage.
    if (!this.child && this.status.state === 'idle') {
      this.everLive = false;
      this.outageSince = null;
      this.down.clear();
      this.lighter = null;
      this.lightenedBy = null;
      this.heavier = [];
      this.recovery = new Recovery(req.settings.autoLighten);
    }
    this.want = next;
    this.part = 1;
    this.restarts = 0;
    this.guard = null;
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
    this.restarts = 0;
    if (this.want.record) this.part += 1;
    this.dropBacklog = true;
    void this.spawnEncoder();
  }

  /** Stop streaming and/or recording; with nothing left, the session ends. */
  stop(what: { stream?: boolean; record?: boolean } = { stream: true, record: true }): void {
    this.d.log.info('stop requested', {
      stream: what.stream ?? false,
      record: what.record ?? false,
    });
    this.want = {
      stream: this.want.stream && !what.stream,
      record: this.want.record && !what.record,
    };
    if (this.want.stream || this.want.record) {
      // One of the two goes on: restart the encoder without the other (a new recording part).
      this.part += 1;
      void this.spawnEncoder();
      return;
    }
    this.seq++;
    this.clearRestart();
    this.set({ state: 'stopping' }, true);
    this.endEncoder(() => {
      this.d.program.close();
      this.status = idle();
      this.post(true);
    });
  }

  /** Quitting: end the session and let ffmpeg finish the recording first. */
  shutdown(): Promise<void> {
    if (!this.child) return Promise.resolve();
    return new Promise((resolve) => {
      this.want = { stream: false, record: false };
      this.seq++;
      this.clearRestart();
      this.endEncoder(resolve);
    });
  }

  private async spawnEncoder(): Promise<void> {
    const seq = ++this.seq;
    this.clearRestart();
    const req = this.request;
    if (!req) return;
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

    const ffmpeg = findFfmpeg();
    if (!ffmpeg) return this.fail('noFfmpeg');
    this.probes ??= Promise.all([
      probeEncoders(ffmpeg),
      probeProtocols(ffmpeg),
      probeAacEncoder(ffmpeg),
    ]).then(([encoders, protocols, aac]) => ({ encoders, protocols, aac }));
    const [{ encoders, protocols, aac }, tls] = await Promise.all([
      this.probes,
      tlsOptionsFor(ffmpeg),
    ]);
    if (seq !== this.seq) return;

    const s = req.settings;
    const encoder = pickEncoder(encoders, s.quality.encoder);
    const profile =
      this.lighter ??
      resolvePerformance(s, {
        cores: cpus().length,
        memoryGB: totalmem() / 1024 ** 3,
        hardwareEncoder: encoder !== 'libx264',
      });
    this.profile = profile;
    if (this.want.stream)
      this.guard ??= new UploadGuard(
        profile.videoKbps,
        floorFor(profile.videoKbps, profile.height),
      );
    const videoKbps = this.want.stream && this.guard ? this.guard.current : profile.videoKbps;
    const { width, height } = streamSize(profile.height);
    const fps = profile.fps;

    // Where it goes: each channel's full address (keys from the keychain), or why it can't.
    let streams: string[] = [];
    if (this.want.stream) {
      const resolved = await resolveDestinations({
        destinations: req.destinations.map(toEngineDestination),
        getKey: this.d.getKey,
        protocols,
        alt: new Set(),
      });
      if (seq !== this.seq) return;
      streams = resolved.urls;
      this.endpoints = streams.map(endpointOf).filter((e): e is Endpoint => e !== null);
      this.status.destinations = resolved.status;
      this.status.srt = protocols.includes('srt');
      if (streams.length === 0 && !this.want.record) return this.fail('noDestinations');
    } else {
      this.status.destinations = [];
    }
    this.outputs = this.status.destinations
      .filter((x) => x.state === 'connecting')
      .map((x) => x.id);
    this.outputs.forEach((id, i) => {
      const e = streams[i] ? endpointOf(streams[i]) : null;
      if (e) this.endpointById.set(id, e);
    });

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
        if (streams.length === 0) return this.fail('recordFolder');
      }
    }

    // The stream window at the stream's size; wait for its first picture.
    this.d.program.start({ width, height, fps });
    const t0 = Date.now();
    while (!this.d.program.frame && Date.now() - t0 < FIRST_FRAME_MS) {
      this.d.program.repaint();
      await new Promise((r) => setTimeout(r, 100));
      if (seq !== this.seq) return;
    }

    const args = buildArgs({
      input: 'raw',
      width,
      height,
      fps,
      videoKbps,
      audioKbps: profile.audioKbps,
      encoder,
      audioEncoder: aac,
      x264Preset: profile.x264Preset,
      ...(s.outputMode === 'advanced' ? { tuning: s.encoding } : {}),
      ...(tls ? { tls } : {}),
      streams,
      record,
    });
    this.targetKbps = videoKbps + profile.audioKbps;
    this.fileKbps = 0;
    this.d.log.info('starting encoder', {
      width,
      height,
      fps,
      kbps: videoKbps,
      encoder,
      outputs: streams.length,
      recording: record !== null,
    });

    noteActivity('spawn ffmpeg');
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
    const video = child.stdin;
    const sound = child.stdio[3] as Writable | null;
    video?.on('error', () => undefined); // EPIPE when ffmpeg goes: its exit is handled below
    sound?.on('error', () => undefined);

    const frameBytes = width * height * 4;
    const black = Buffer.alloc(frameBytes);
    const audio = new AudioClock(() => sound);
    this.audio = audio;
    this.d.program.onPcm((chunk) => audio.write(chunk));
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
    this.startHealthLog(fps);

    const started = Date.now();
    this.encoderStarted = started;
    this.droppedUpload = 0;
    this.guard?.restarted(started);
    this.recovery.restarted();
    const back = this.heavier.at(-1);
    this.set(
      {
        recordingPath: record,
        pipeline: 'cpu',
        delayMs: null,
        adaptedKbps: videoKbps < profile.videoKbps ? videoKbps : null,
        advice: this.guard?.atFloor ? 'upload' : null,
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

    if (child.stderr) {
      createInterface({ input: child.stderr }).on('line', (raw) => this.onLine(raw, seq));
    }
    child.on('exit', (code, signal) => this.onExit(seq, started, code, signal));
  }

  private onLine(raw: string, seq: number): void {
    if (seq !== this.seq) return;
    const line = redactKeys(raw);
    const p = parseProgress(line);
    if (p) {
      const live = this.status.state === 'starting' && p.time > 1;
      // Back after a drop or a catch-up restart: the timer keeps counting from the first time.
      const since =
        this.everLive && this.status.since ? this.status.since : new Date().toISOString();
      if (live) {
        this.droppedAtLive = this.pump?.dropped ?? 0;
        if (this.want.stream) this.onAir();
      }
      // How far behind live the stream leaves this computer: real time (the sound's clock)
      // against the time ffmpeg has got out. An upload that can't keep up makes it grow.
      const delayMs = this.audio?.started
        ? Math.max(0, Math.round(this.audio.elapsedMs() - p.time * 1000))
        : null;
      if (delayMs !== null && this.status.state === 'live' && this.want.stream) {
        this.logDip(this.dips.next(delayMs, Date.now()));
        this.keepUp(delayMs);
      }
      this.set(
        {
          delayMs,
          fps: p.fps,
          // ffmpeg says "N/A" when tee'ing or writing MP4: the recording's growth, else the target.
          kbps: p.kbps || this.fileKbps || (this.want.stream ? this.targetKbps : 0),
          kbpsSource: p.kbps || this.fileKbps ? 'measured' : 'target',
          speed: p.speed,
          dropped: Math.max(0, (this.pump?.dropped ?? 0) - this.droppedAtLive),
          droppedUpload: this.droppedUpload,
          ...(live
            ? {
                state: 'live',
                since,
                destinations: this.status.destinations.map((x) =>
                  x.state === 'connecting' ? { ...x, state: 'ok' as const } : x,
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
    if (dip) this.d.log.info('upload dip', { ...dip, kbps: this.guard?.current ?? null });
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

  private onExit(seq: number, started: number, code: number | null, signal: string | null): void {
    this.stopHealthLog();
    this.pump?.stop();
    this.pump = null;
    this.d.program.onPcm(null);
    this.child = null;
    if (seq !== this.seq || (!this.want.stream && !this.want.record)) return;
    this.d.log.warn('encoder stopped', {
      code,
      signal,
      last: this.tail.slice(-3).join(' | '),
    });
    // It had been live and the connection went (an outage): keep trying, quietly, for a while.
    if (this.want.stream && this.everLive) return this.reconnectLater();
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
    this.pump?.stop();
    this.pump = null;
    this.d.program.onPcm(null);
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
    this.clearRestart();
    this.endEncoder(() => this.d.program.close());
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
      const pump = this.pump;
      if (!pump) return;
      this.d.log.info('stream health', {
        state: this.status.state,
        fps: this.status.fps,
        speed: this.status.speed,
        windowFps: Math.round((this.paints / HEALTH_LOG_MS) * 10_000) / 10,
        paint: this.d.program.takePaintStats(),
        delayMs: this.status.delayMs,
        kbps: this.guard?.current ?? null,
        framesBehind: pump.behind,
        lateFrames: pump.dropped,
        targetFps: fps,
        loopMaxMs: Math.round((this.loopDelay?.max ?? 0) / 1e6),
        loopP99Ms: Math.round((this.loopDelay?.percentile(99) ?? 0) / 1e6),
        ...this.audio?.report(),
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
    let sent = this.pump?.framesSent ?? 0;
    let dropped = this.pump?.dropped ?? 0;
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
      const pump = this.pump;
      if (!pump || this.status.state !== 'live') return;
      const late = pump.dropped - dropped;
      // Late because the upload stalled, or while starting: not the computer's doing.
      const stalled = (this.status.delayMs ?? 0) > UPLOAD_LATE_MS;
      if (stalled) this.droppedUpload += late;
      const counts = !stalled && Date.now() - this.encoderStarted >= WARM_UP_MS;
      this.samples.push({
        speed: this.status.speed,
        sent: pump.framesSent - sent,
        dropped: counts ? late : 0,
      });
      if (this.samples.length > RESTORE_SAMPLES) this.samples.shift();
      sent = pump.framesSent;
      dropped = pump.dropped;
      const uploadBound = this.status.adaptedKbps !== null || (this.status.delayMs ?? 0) > 1500;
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

  /** On air (first time, or back after a drop). */
  private onAir(): void {
    if (this.outageSince !== null)
      this.d.log.info('stream reconnected', {
        afterSeconds: Math.round((Date.now() - this.outageSince) / 1000),
      });
    this.everLive = true;
    this.outageSince = null;
    this.checks = 0;
    this.reconnectTries = 0;
    this.down.clear();
    if (this.status.error === 'reconnecting') this.status.error = null;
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
