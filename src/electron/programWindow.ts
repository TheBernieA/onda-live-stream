import { BrowserWindow, ipcMain, type IpcMainEvent } from 'electron';
import type { Logger } from '../engine/logger';
import { Channels } from './ipcContract';
import { secureWebPreferences } from './security/hardening';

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
  /** The newest frame painted. */
  frame: ProgramFrame | null = null;
  /** The stream's size (frames painted at another scale are brought to it). */
  private size = { width: 0, height: 0 };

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

  /** Open (or reopen at a new size) and start painting at `fps`. */
  start(o: { width: number; height: number; fps: number }): void {
    if (this.open && this.win) {
      const [w, h] = this.win.getContentSize();
      if (w === o.width && h === o.height) {
        this.win.webContents.setFrameRate(o.fps);
        return;
      }
      this.close();
    }
    this.size = { width: o.width, height: o.height };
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
        offscreen: true,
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
      const got = image.getSize();
      // A screen scale other than 1 paints bigger than the stream: bring it to the stream's size.
      const sized =
        got.width === this.size.width && got.height === this.size.height
          ? image
          : image.resize({ ...this.size, quality: 'good' });
      this.frame = { data: sized.toBitmap(), ...this.size };
    });
    win.webContents.on('render-process-gone', (_e, details) => {
      this.d.log.warn('stream window crashed; reopening', { reason: details.reason });
      this.close();
      this.start(o);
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
