import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { join } from 'node:path';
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
import { anyReachable, endpointOf, type Endpoint } from '../engine/reachability';
import { UploadGuard } from '../engine/uploadGuard';
import type { Logger } from '../engine/logger';
import { resolvePerformance, streamSize } from '../engine/performance';
import type { StreamSettings, StreamStatus } from '../engine/types';
import type { ProgramWindow } from './programWindow';
import { recordingFolder, toEngineDestination, type SessionDestination } from './sessionPlan';

/** Restarts after ffmpeg stops on its own: 2, 5, 10, 20 s, then every 30 s (10 tries). */
const BACKOFF_MS = [2000, 5000, 10_000, 20_000, 30_000];
const MAX_RESTARTS = 10;
/** Live this long without trouble: the next failure starts the backoff over. */
const STEADY_MS = 60_000;
/** Stopping: ffmpeg gets this long to finish the files, then it's killed. */
const STOP_GRACE_MS = 6000;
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
  /** The channels' servers, to check the network before a restart. */
  private endpoints: Endpoint[] = [];
  /** Frames the pump had dropped when the stream went live (start-up isn't counted). */
  private droppedAtLive = 0;
  private probes: Promise<{
    encoders: string[];
    protocols: string[];
    aac: 'aac' | 'aac_at';
  }> | null = null;

  constructor(private readonly d: SessionDeps) {}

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
    this.request = { destinations: req.destinations, settings: req.settings };
    const next = { stream: this.want.stream || req.stream, record: this.want.record || req.record };
    if (next.stream === this.want.stream && next.record === this.want.record && this.child) return;
    this.want = next;
    this.part = 1;
    this.restarts = 0;
    this.guard = null;
    void this.spawnEncoder();
  }

  /** Stop streaming and/or recording; with nothing left, the session ends. */
  stop(what: { stream?: boolean; record?: boolean } = { stream: true, record: true }): void {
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
    if (this.child) await new Promise<void>((r) => this.endEncoder(r));
    if (seq !== this.seq) return;
    this.set(
      { state: 'starting', error: null, streaming: this.want.stream, recording: this.want.record },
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
    const profile = resolvePerformance(s, {
      cores: cpus().length,
      memoryGB: totalmem() / 1024 ** 3,
      hardwareEncoder: encoder !== 'libx264',
    });
    if (this.want.stream) this.guard ??= new UploadGuard(profile.videoKbps);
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
    this.d.log.info('starting encoder', {
      width,
      height,
      fps,
      kbps: videoKbps,
      encoder,
      outputs: streams.length,
      recording: record !== null,
    });

    const child = spawn(ffmpeg, args, {
      stdio: ['pipe', 'ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.child = child;
    this.tail = [];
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
    this.guard?.restarted(started);
    this.set(
      {
        recordingPath: record,
        pipeline: 'cpu',
        delayMs: null,
        adaptedKbps: videoKbps < profile.videoKbps ? videoKbps : null,
        advice: this.guard?.atFloor ? 'upload' : null,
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
      if (live) this.droppedAtLive = this.pump?.dropped ?? 0;
      // How far behind live the stream leaves this computer: real time (the sound's clock)
      // against the time ffmpeg has got out. An upload that can't keep up makes it grow.
      const delayMs = this.audio?.started
        ? Math.max(0, Math.round(this.audio.elapsedMs() - p.time * 1000))
        : null;
      if (delayMs !== null && this.status.state === 'live' && this.want.stream)
        this.keepUp(delayMs);
      this.set(
        {
          delayMs,
          fps: p.fps,
          kbps: p.kbps,
          speed: p.speed,
          dropped: Math.max(0, (this.pump?.dropped ?? 0) - this.droppedAtLive),
          ...(live
            ? {
                state: 'live',
                since: new Date().toISOString(),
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
    // One channel failed; the others carry on.
    const slave = /Slave muxer #(\d+) failed/i.exec(line);
    if (slave) {
      const id = this.outputs[Number(slave[1])];
      const reason = destinationFailure(line, this.tail);
      this.d.log.warn('destination failed', { id, reason });
      if (id) {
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
    this.tail.push(line);
    if (this.tail.length > 40) this.tail.shift();
  }

  /** The upload guard's answer to the delay: restart lower, or to throw a backlog away. */
  private keepUp(delayMs: number): void {
    const action = this.guard?.next(delayMs, Date.now());
    if (!action) return;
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
    void this.spawnEncoder();
  }

  private onExit(seq: number, started: number, code: number | null, signal: string | null): void {
    this.stopHealthLog();
    this.pump?.stop();
    this.pump = null;
    this.d.program.onPcm(null);
    this.child = null;
    if (seq !== this.seq || (!this.want.stream && !this.want.record)) return;
    // It stopped on its own: try again, with backoff (a recording continues as a new part).
    this.d.log.warn('encoder stopped', {
      code,
      signal,
      last: this.tail.slice(-3).join(' | '),
    });
    if (Date.now() - started > STEADY_MS) this.restarts = 0;
    if (this.restarts >= MAX_RESTARTS) return this.fail('encoderStopped');
    const wait = BACKOFF_MS[Math.min(this.restarts, BACKOFF_MS.length - 1)] ?? 30_000;
    this.restarts++;
    this.part++;
    this.set({ state: 'starting' }, true);
    this.restartTimer = setTimeout(() => void this.spawnEncoder(), wait);
  }

  /** Close ffmpeg's inputs so it finishes its files; kill it if it doesn't. */
  private endEncoder(done: () => void): void {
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
    const kill = setTimeout(() => child.kill('SIGKILL'), STOP_GRACE_MS);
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
        ...this.audio?.report(),
      });
      this.paints = 0;
    }, HEALTH_LOG_MS);
  }

  private stopHealthLog(): void {
    if (this.healthTimer) clearInterval(this.healthTimer);
    this.healthTimer = null;
    this.d.program.onPaint(null);
  }

  private clearRestart(): void {
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = null;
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
