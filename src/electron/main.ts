import { app, BrowserWindow, shell } from 'electron';
import { join } from 'node:path';
import { configureFfmpeg } from '../engine/ffmpeg';
import { consoleLogger } from '../engine/logger';
import { Accounts } from './accounts/accounts';
import { GOOGLE } from './accounts/google';
import { openLoopback } from './accounts/loopback';
import { ChatHub } from './chat/chatHub';
import { registerIpc } from './ipc';
import { Channels, type ChatEvent } from './ipcContract';
import { MediaLibrary } from './media/mediaLibrary';
import { APP_ORIGIN, handleAppScheme, registerSchemes } from './appProtocol';
import { handleMediaScheme } from './media/mediaProtocol';
import { SecretStore } from './secretStore';
import { installDevCsp, installGuards, secureWebPreferences } from './security/hardening';
import { isTrustedPageUrl } from './security/trust';

/** The top bar's height; the page draws its own title bar to match (see TopBar.tsx). */
const TITLE_BAR_HEIGHT = 52;
const BACKGROUND = '#07070a';

const log = consoleLogger('main');
const here = import.meta.dirname;
const rendererDir = join(here, '../renderer');

const isOurPage = (url: string | undefined): boolean =>
  isTrustedPageUrl(url, process.env.ELECTRON_RENDERER_URL, `${APP_ORIGIN}/`);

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
  else void win.loadURL(`${APP_ORIGIN}/studio/index.html`);
  return win;
}

/** main → page events, only to Onda's own pages. */
function postToPages(e: ChatEvent): void {
  for (const win of BrowserWindow.getAllWindows())
    if (isOurPage(win.webContents.getURL())) win.webContents.send(Channels.chatEvent, e);
}

/** Back to Onda after signing in in the browser. */
function focusApp(): void {
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  if (process.platform === 'darwin') app.focus({ steal: true });
  win.focus();
}

app.setName('Onda');
registerSchemes();
void app.whenReady().then(() => {
  handleAppScheme(rendererDir);
  installGuards(log, isOurPage);
  installDevCsp();
  // The packaged app carries its ffmpeg in Resources/resources/ffmpeg (electron-builder's
  // extraResources); from the source, the engine finds resources/ffmpeg/<platform>-<arch>.
  configureFfmpeg({
    dataDir: app.getPath('userData'),
    shippedDir: app.isPackaged ? join(process.resourcesPath, 'resources', 'ffmpeg') : null,
  });
  const media = new MediaLibrary(join(app.getPath('userData'), 'media-library.json'));
  handleMediaScheme(media);
  const secrets = new SecretStore(join(app.getPath('userData'), 'secrets.json'));
  const accounts = new Accounts({
    secrets,
    fetch: (input, init) => fetch(input, init),
    openLoopback,
    openBrowser: (url) => shell.openExternal(url),
    focusApp,
    log: log.child('accounts'),
    google: {
      clientId: GOOGLE.clientId,
      clientSecret: import.meta.env.MAIN_VITE_GOOGLE_CLIENT_SECRET,
    },
  });
  const chat = new ChatHub({
    accounts,
    fetch: (input, init) => fetch(input, init),
    post: postToPages,
    log: log.child('chat'),
  });
  registerIpc({ isOurPage, media, secrets, accounts, chat, log: log.child('ipc') });
  createStudioWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createStudioWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
