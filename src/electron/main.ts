import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configureFfmpeg, findFfmpeg, probeAacEncoder, probeEncoders } from '../engine/ffmpeg';
import { consoleLogger } from '../engine/logger';
import { STREAM_ENCODERS, type StreamEncoderId } from '../engine/types';
import { Channels, type EncoderSupport } from './ipcContract';
import { installDevCsp, installGuards, secureWebPreferences } from './security/hardening';
import { isTrustedPageUrl } from './security/trust';

/** The top bar's height; the page draws its own title bar to match (see TopBar.tsx). */
const TITLE_BAR_HEIGHT = 52;
const BACKGROUND = '#07070a';

const log = consoleLogger('main');
const here = import.meta.dirname;
const rendererDir = join(here, '../renderer');

const isOurPage = (url: string | undefined): boolean =>
  isTrustedPageUrl(url, process.env.ELECTRON_RENDERER_URL, pathToFileURL(rendererDir).href + '/');
const trusted = (e: IpcMainInvokeEvent): boolean => isOurPage(e.senderFrame?.url);

const isEncoder = (n: string): n is StreamEncoderId =>
  (STREAM_ENCODERS as readonly string[]).includes(n);

/** Encoders that really work here: ffmpeg encodes a few test frames with each (once per run). */
async function detectEncoders(): Promise<EncoderSupport> {
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) return { ffmpeg: false, video: [], appleAac: false };
  const [video, aac] = await Promise.all([probeEncoders(ffmpeg), probeAacEncoder(ffmpeg)]);
  return { ffmpeg: true, video: video.filter(isEncoder), appleAac: aac === 'aac_at' };
}

function createStudioWindow(): BrowserWindow {
  const mac = process.platform === 'darwin';
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1100,
    minHeight: 680,
    show: false,
    backgroundColor: BACKGROUND,
    title: 'Onda',
    // The studio draws its own title bar: traffic lights inset on the Mac, overlay buttons on Windows.
    titleBarStyle: 'hidden',
    ...(mac
      ? { trafficLightPosition: { x: 18, y: 18 } }
      : {
          titleBarOverlay: { color: BACKGROUND, symbolColor: '#a1a1aa', height: TITLE_BAR_HEIGHT },
        }),
    webPreferences: secureWebPreferences(join(here, '../preload/studio.cjs')),
  });
  win.once('ready-to-show', () => win.show());

  const dev = process.env.ELECTRON_RENDERER_URL;
  if (dev) void win.loadURL(`${dev}/studio/index.html`);
  else void win.loadFile(join(rendererDir, 'studio/index.html'));
  return win;
}

app.setName('Onda');
void app.whenReady().then(() => {
  installGuards(log, isOurPage);
  installDevCsp();
  // The packaged app carries its ffmpeg in Resources/resources/ffmpeg (electron-builder's
  // extraResources); from the source, the engine finds resources/ffmpeg/<platform>-<arch>.
  configureFfmpeg({
    dataDir: app.getPath('userData'),
    shippedDir: app.isPackaged ? join(process.resourcesPath, 'resources', 'ffmpeg') : null,
  });
  ipcMain.handle(Channels.detectEncoders, (e) => (trusted(e) ? detectEncoders() : null));
  createStudioWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createStudioWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
