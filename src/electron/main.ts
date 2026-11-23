import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { consoleLogger } from '../engine/logger';
import { installDevCsp, installGuards, secureWebPreferences } from './security/hardening';

/** The top bar's height; the page draws its own title bar to match (see TopBar.tsx). */
const TITLE_BAR_HEIGHT = 52;
const BACKGROUND = '#07070a';

const log = consoleLogger('main');
const here = import.meta.dirname;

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
  else void win.loadFile(join(here, '../renderer/studio/index.html'));
  return win;
}

app.setName('Onda');
void app.whenReady().then(() => {
  installGuards(log);
  installDevCsp();
  createStudioWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createStudioWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
