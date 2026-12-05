import { BrowserWindow, ipcMain, type IpcMainEvent } from 'electron';
import { z } from 'zod';
import type { Logger } from '../engine/logger';
import type { EncodeConfig, EncoderReport } from '../engine/types';
import { Channels } from './ipcContract';
import { secureWebPreferences } from './security/hardening';
import { noteActivity } from './stallWatch';
import { TextureRelay, type Watcher } from './textureRelay';

/** Paints in a row at the wrong size before the window is reopened at the right one (2 s). */
const RESIZE_GIVE_UP = 60;
/** How big a part from the studio may be (the logo is a data URL of up to ~2 MB). */
const MAX_PART_BYTES = 4_000_000;

/** What the stream page's encoder is told: start, a new bitrate, a keyframe, or stop. */
export type EncodeCommand = EncodeConfig | { keyframe: true } | { bitrate: number } | null;

/** An encoded frame from the stream page (GPU pipeline). */
export interface EncodedFrame {
  data: Uint8Array;
  key: boolean;
  /** When it was made, in ms since encoding started. */
  ms: number;
  /** The encoder's configuration record (avcC), on keyframes. */
  config: Uint8Array | null;
}

const ReportSchema: z.ZodType<EncoderReport> = z.union([
  z.object({
    type: z.literal('caps'),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    fps: z.number().positive(),
    hardware: z.boolean(),
  }),
  z.object({
    type: z.literal('stats'),
    encoded: z.number().nonnegative(),
    dropped: z.number().nonnegative(),
    encodeMs: z.number().nonnegative(),
  }),
  z.object({ type: z.literal('error'), message: z.string().max(2000) }),
]);

/** Nobody else watches the stream picture as GPU frames (the studio draws its own). */
const NO_WATCHERS = new Map<number, Watcher>();

export interface ProgramFrame {
  /** BGRA pixels, width × height × 4 bytes. */
  data: Buffer;
  width: number;
  height: number;
}

/**
 * The stream window: a hidden, offscreen window that draws Live at the stream's size (the
 * studio's own Picture, sent what to show by the studio) and mixes the stream's sound. Its
 * newest frame and its sound go to the session. Its sound never plays on the speakers.
 */
/** Crashes this close together count as a run (reopens wait 1, 2, 4… s, at most 30 s). */
const CRASH_WINDOW_MS = 5 * 60_000;
const CRASH_WAIT_MAX_MS = 30_000;
/** The same console message is logged at most this often. */
const CONSOLE_EVERY_MS = 10_000;

export class ProgramWindow {
  /** Recent crashes (their times), for waiting longer between reopens. */
  private crashes: number[] = [];
  /** Counts starts and closes: a delayed reopen goes ahead only if nothing happened since. */
  private opens = 0;
  /** Console messages logged lately, and how often each repeated since. */
  private readonly consoleSeen = new Map<string, { at: number; repeats: number }>();

  private win: BrowserWindow | null = null;
  /** The newest of each part, so a (re)loaded window starts on what Live shows now. */
  private parts = new Map<string, unknown>();
  private pcmListener: ((chunk: Buffer) => void) | null = null;
  private paintListener: (() => void) | null = null;
  /** For the health log: paints, main-process time spent on them, and the size they came at. */
  private paintCost = { count: 0, ms: 0, maxMs: 0, width: 0, height: 0 };
  /** The newest frame painted. */
  frame: ProgramFrame | null = null;
  /** The stream's size (frames painted at another scale are brought to it). */
  private size = { width: 0, height: 0 };
  private fps = 30;
  /** Paints in a row at another size than the stream's (each is scaled here, on the CPU). */
  private offSize = 0;
  /** The window was resized in place (not reopened) since it opened. */
  private resized = false;
  /** GPU pipeline: the picture stays on the GPU (shared textures) for the page's encoder. */
  private gpu = false;
  /** The page has loaded and listens (commands sent before then wait). */
  private ready = false;
  /** This window's page has been ready before: a new "ready" means it reloaded. */
  private everReady = false;
  private pendingEncode: EncodeConfig | null = null;
  private pendingProbe: EncodeConfig | null = null;
  private videoListener: ((f: EncodedFrame) => void) | null = null;
  private reportListener: ((r: EncoderReport) => void) | null = null;
  private reopenListener: (() => void) | null = null;
  /** GPU pipeline: each painted texture to the page's encoder (newest wins). */
  readonly relay: TextureRelay;

  constructor(
    private readonly d: {
      preload: string;
      /** The stream page's URL (dev server or onda://app). */
      url: string;
      isOurPage: (url: string | undefined) => boolean;
      log: Logger;
    },
  ) {
    this.relay = new TextureRelay({
      log: d.log,
      pageFrame: () =>
        this.gpu && this.win && !this.win.isDestroyed() ? this.win.webContents.mainFrame : null,
      light: () => false,
      debug: process.env.ONDA_FFMPEG_DEBUG === '1',
    });
    ipcMain.on(Channels.programPush, (e, part: unknown) => {
      if (!this.trusted(e) || !isPart(part)) return;
      noteActivity(`part:${part.part}`);
      this.parts.set(part.part, part);
      this.win?.webContents.send(Channels.programPart, part);
    });
    ipcMain.on(Channels.programReady, (e) => {
      if (!this.fromWindow(e)) return;
      const reloaded = this.everReady;
      this.everReady = true;
      this.ready = true;
      for (const part of this.parts.values())
        this.win?.webContents.send(Channels.programPart, part);
      // Asked for before the page had loaded.
      if (this.pendingProbe) this.probe(this.pendingProbe);
      if (this.pendingEncode) this.encode(this.pendingEncode);
      // The page reloaded (a development hot reload, or anything else that navigates it): an
      // encoder that was running on it is gone, so it must start again, as after a crash.
      if (reloaded) {
        this.d.log.warn('stream window reloaded');
        this.reopenListener?.();
      }
    });
    ipcMain.on(
      Channels.programVideo,
      (e, data: unknown, key: unknown, timestampUs: unknown, config: unknown) => {
        if (!this.fromWindow(e) || !(data instanceof Uint8Array)) return;
        this.videoListener?.({
          data,
          key: key === true,
          ms:
            typeof timestampUs === 'number' && Number.isFinite(timestampUs)
              ? timestampUs / 1000
              : 0,
          config: config instanceof Uint8Array ? config : null,
        });
      },
    );
    ipcMain.on(Channels.programEncoder, (e, raw: unknown) => {
      if (!this.fromWindow(e)) return;
      const r = ReportSchema.safeParse(raw);
      if (r.success) this.reportListener?.(r.data);
    });
    ipcMain.on(Channels.programPcm, (e, chunk: unknown) => {
      if (!this.fromWindow(e) || !(chunk instanceof Uint8Array || chunk instanceof ArrayBuffer))
        return;
      this.pcmListener?.(Buffer.from(chunk instanceof ArrayBuffer ? new Uint8Array(chunk) : chunk));
    });
  }

  get open(): boolean {
    return this.win !== null && !this.win.isDestroyed();
  }

  /** Called with each batch of the stream's sound (48 kHz stereo float32, interleaved). */
  onPcm(fn: ((chunk: Buffer) => void) | null): void {
    this.pcmListener = fn;
  }

  /** Paints since the last call, and what they cost this process (then starts counting again). */
  takePaintStats(): { paints: number; avgMs: number; maxMs: number; size: string } {
    const c = this.paintCost;
    this.paintCost = { count: 0, ms: 0, maxMs: 0, width: c.width, height: c.height };
    return {
      paints: c.count,
      avgMs: c.count ? Math.round((c.ms / c.count) * 10) / 10 : 0,
      maxMs: Math.round(c.maxMs),
      size: `${c.width}x${c.height}`,
    };
  }

  /** GPU pipeline: each encoded frame from the page. */
  onVideo(fn: ((f: EncodedFrame) => void) | null): void {
    this.videoListener = fn;
  }

  /** GPU pipeline: the encoder's reports (caps, stats, errors). */
  onEncoderReport(fn: ((r: EncoderReport) => void) | null): void {
    this.reportListener = fn;
  }

  /** The window crashed and was reopened (an encoder on its page must start again). */
  onReopen(fn: (() => void) | null): void {
    this.reopenListener = fn;
  }

  /** Which pipeline the open window paints for (null: closed). */
  get pipeline(): 'gpu' | 'cpu' | null {
    return this.open ? (this.gpu ? 'gpu' : 'cpu') : null;
  }

  /** Tell the page's encoder to start (waits for the page if it hasn't loaded), change or stop. */
  encode(cmd: EncodeCommand): void {
    if (cmd && !('keyframe' in cmd) && !('bitrate' in cmd)) {
      if (!this.ready) {
        this.pendingEncode = cmd;
        return;
      }
      this.pendingEncode = null;
    }
    if (cmd === null) this.pendingEncode = null;
    if (this.ready && this.open) this.win?.webContents.send(Channels.programEncode, cmd);
  }

  /** Ask whether the hardware encoder can do this size (the answer is a 'caps' report). */
  probe(cfg: EncodeConfig): void {
    if (!this.ready || !this.open) {
      this.pendingProbe = cfg;
      return;
    }
    this.pendingProbe = null;
    this.win?.webContents.send(Channels.programProbe, cfg);
  }

  /** Called on each paint (for the health log). */
  onPaint(fn: (() => void) | null): void {
    this.paintListener = fn;
  }

  /**
   * Open, or resize the open window, and paint at `fps`. Resizing keeps the page (a mode
   * change mid-stream mustn't restart its videos, music or camera effects).
   */
  start(o: { width: number; height: number; fps: number; gpu?: boolean }): void {
    this.opens++;
    const gpu = o.gpu ?? false;
    // The other pipeline: a window can't change how it paints, so it's reopened.
    if (this.open && gpu !== this.gpu) {
      this.d.log.info('stream window reopened for the other pipeline', {
        pipeline: gpu ? 'gpu' : 'cpu',
      });
      this.close();
    }
    this.fps = o.fps;
    if (this.open && this.win) {
      const [w, h] = this.win.getContentSize();
      this.win.webContents.setFrameRate(o.fps);
      if (w === o.width && h === o.height) return;
      this.d.log.info('stream window resized', { size: `${o.width}x${o.height}` });
      noteActivity('program:resize');
      this.size = { width: o.width, height: o.height };
      this.frame = null;
      this.offSize = 0;
      this.resized = true;
      this.win.setContentSize(o.width, o.height);
      this.win.webContents.invalidate();
      return;
    }
    this.size = { width: o.width, height: o.height };
    this.offSize = 0;
    this.resized = false;
    this.gpu = gpu;
    this.ready = false;
    this.everReady = false;
    const win = new BrowserWindow({
      width: o.width,
      height: o.height,
      useContentSize: true,
      show: false,
      frame: false,
      enableLargerThanScreen: true,
      backgroundColor: '#000000',
      webPreferences: {
        ...secureWebPreferences(this.d.preload),
        // Painted at the stream's own size whatever the screen's scale (a Retina screen would
        // otherwise paint 4× the pixels, to be shrunk again here).
        // GPU pipeline: the picture stays on the GPU as shared textures for the page's encoder.
        offscreen: gpu
          ? { useSharedTexture: true, deviceScaleFactor: 1 }
          : { deviceScaleFactor: 1 },
        backgroundThrottling: false,
        // Its videos and music start with sound, with nobody to click (the window is muted:
        // the sound goes into the stream mix).
        autoplayPolicy: 'no-user-gesture-required',
      },
    });
    this.win = win;
    this.frame = null;
    // Its sound is captured into the stream, never played here.
    win.webContents.setAudioMuted(true);
    win.webContents.setFrameRate(o.fps);
    win.webContents.on('paint', (e, _dirty, image) => {
      const t0 = performance.now();
      if (gpu) {
        // Nothing comes to the CPU: the texture goes to the page's encoder.
        this.relay.onTexture(e.texture ?? null, NO_WATCHERS);
        const c = this.paintCost;
        c.count++;
        const ms = performance.now() - t0;
        c.ms += ms;
        c.maxMs = Math.max(c.maxMs, ms);
        c.width = this.size.width;
        c.height = this.size.height;
        this.paintListener?.();
        return;
      }
      const got = image.getSize();
      // A screen scale other than 1 paints bigger than the stream: bring it to the stream's size.
      const fits = got.width === this.size.width && got.height === this.size.height;
      this.offSize = fits ? 0 : this.offSize + 1;
      // A resize in place that didn't take (the OS kept the old size; never seen on a Mac):
      // reopen at the stream's size rather than scale every frame for the rest of the stream.
      // (A screen scale other than 1 doesn't count: deviceScaleFactor is 1.)
      // Only after a resize in place: a fresh window that can't have the size either (a small
      // screen) is scaled, as before, rather than reopened over and over.
      if (this.resized && this.offSize === RESIZE_GIVE_UP) {
        this.d.log.warn('stream window kept another size; reopening', {
          got: `${got.width}x${got.height}`,
          want: `${this.size.width}x${this.size.height}`,
        });
        const now = { ...this.size, fps: this.fps, gpu: this.gpu };
        setImmediate(() => {
          this.close();
          this.start(now);
        });
      }
      const sized = fits ? image : image.resize({ ...this.size, quality: 'good' });
      this.frame = { data: sized.toBitmap(), ...this.size };
      const ms = performance.now() - t0;
      const c = this.paintCost;
      c.count++;
      c.ms += ms;
      c.maxMs = Math.max(c.maxMs, ms);
      c.width = got.width;
      c.height = got.height;
      this.paintListener?.();
    });
    // Reloading: nothing goes to the page until it says it's ready again.
    win.webContents.on('did-start-loading', () => {
      if (this.win === win) this.ready = false;
    });
    win.webContents.on('render-process-gone', (_e, details) => {
      // At its current size and rate (a mode change since resized it, without reopening).
      const now = { ...this.size, fps: this.fps, gpu: this.gpu };
      // Crashing again and again (a page that runs out of memory after hours): wait longer
      // between reopens instead of churning main and ffmpeg in a loop.
      const at = Date.now();
      this.crashes = [...this.crashes.filter((t) => at - t < CRASH_WINDOW_MS), at];
      const wait = Math.min(CRASH_WAIT_MAX_MS, 1000 * 2 ** (this.crashes.length - 2));
      this.d.log.warn('stream window crashed; reopening', {
        reason: details.reason,
        inSeconds: this.crashes.length > 1 ? wait / 1000 : 0,
      });
      this.close();
      const opened = this.opens;
      const reopen = (): void => {
        if (this.opens !== opened) return; // started or closed since: not ours to reopen
        this.start(now);
        this.reopenListener?.();
      };
      if (this.crashes.length > 1) setTimeout(reopen, wait);
      else reopen();
    });
    // Problems inside the stream page (it has no screen to show them) go to the log, each
    // message at most once per CONSOLE_EVERY_MS (one repeating every frame flooded the log).
    win.webContents.on('console-message', (ev) => {
      if (ev.level !== 'warning' && ev.level !== 'error') return;
      const message = ev.message.slice(0, 400);
      const now = Date.now();
      const seen = this.consoleSeen.get(message);
      if (seen && now - seen.at < CONSOLE_EVERY_MS) {
        seen.repeats++;
        return;
      }
      if (this.consoleSeen.size > 200) this.consoleSeen.clear();
      this.consoleSeen.set(message, { at: now, repeats: 0 });
      this.d.log.warn('stream page', {
        level: ev.level,
        message,
        ...(seen?.repeats ? { repeatedSince: seen.repeats } : {}),
      });
    });
    win.on('closed', () => {
      if (this.win === win) this.win = null;
    });
    void win.loadURL(this.d.url);
  }

  /** Ask for a fresh frame now (the window paints only on change). */
  repaint(): void {
    this.win?.webContents.invalidate();
  }

  close(): void {
    this.opens++;
    const win = this.win;
    this.win = null;
    this.frame = null;
    this.ready = false;
    this.pendingEncode = null;
    this.pendingProbe = null;
    this.relay.release();
    if (win && !win.isDestroyed()) win.destroy();
  }

  private trusted(e: IpcMainEvent): boolean {
    return this.d.isOurPage(e.senderFrame?.url);
  }

  private fromWindow(e: IpcMainEvent): boolean {
    return this.win !== null && e.sender === this.win.webContents && this.trusted(e);
  }
}

function isPart(v: unknown): v is { part: string } {
  if (typeof v !== 'object' || v === null || typeof (v as { part?: unknown }).part !== 'string')
    return false;
  // The stream window checks each part against its schema; here only that it's a sane size.
  try {
    return JSON.stringify(v).length <= MAX_PART_BYTES;
  } catch {
    return false;
  }
}
