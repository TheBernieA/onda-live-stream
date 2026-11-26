import { BrowserWindow, ipcMain, type IpcMainEvent } from 'electron';
import type { Logger } from '../engine/logger';
import { Channels } from './ipcContract';
import { secureWebPreferences } from './security/hardening';
import { noteActivity } from './stallWatch';

/** Paints in a row at the wrong size before the window is reopened at the right one (2 s). */
const RESIZE_GIVE_UP = 60;
/** How big a part from the studio may be (the logo is a data URL of up to ~2 MB). */
const MAX_PART_BYTES = 4_000_000;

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
export class ProgramWindow {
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

  constructor(
    private readonly d: {
      preload: string;
      /** The stream page's URL (dev server or onda://app). */
      url: string;
      isOurPage: (url: string | undefined) => boolean;
      log: Logger;
    },
  ) {
    ipcMain.on(Channels.programPush, (e, part: unknown) => {
      if (!this.trusted(e) || !isPart(part)) return;
      noteActivity(`part:${part.part}`);
      this.parts.set(part.part, part);
      this.win?.webContents.send(Channels.programPart, part);
    });
    ipcMain.on(Channels.programReady, (e) => {
      if (!this.fromWindow(e)) return;
      for (const part of this.parts.values())
        this.win?.webContents.send(Channels.programPart, part);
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

  /** Called on each paint (for the health log). */
  onPaint(fn: (() => void) | null): void {
    this.paintListener = fn;
  }

  /**
   * Open, or resize the open window, and paint at `fps`. Resizing keeps the page (a mode
   * change mid-stream mustn't restart its videos, music or camera effects).
   */
  start(o: { width: number; height: number; fps: number }): void {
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
        offscreen: { deviceScaleFactor: 1 },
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
    win.webContents.on('paint', (_e, _dirty, image) => {
      const t0 = performance.now();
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
        const now = { ...this.size, fps: this.fps };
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
    win.webContents.on('render-process-gone', (_e, details) => {
      this.d.log.warn('stream window crashed; reopening', { reason: details.reason });
      // At its current size and rate (a mode change since resized it, without reopening).
      const now = { ...this.size, fps: this.fps };
      this.close();
      this.start(now);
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
    const win = this.win;
    this.win = null;
    this.frame = null;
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
