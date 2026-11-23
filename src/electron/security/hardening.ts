import { app, session, shell, type WebContents, type WebPreferences } from 'electron';
import { devCsp, isSafeExternalUrl } from './csp';
import type { Logger } from '../../engine/logger';

/** Hardened webPreferences for every window (ported from Lampstand). */
export function secureWebPreferences(preload: string): WebPreferences {
  return {
    contextIsolation: true,
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    experimentalFeatures: false,
    spellcheck: false,
    webviewTag: false,
    navigateOnDragDrop: false,
    preload,
  };
}

function lockDown(wc: WebContents, log: Logger): void {
  wc.on('will-navigate', (e, url) => {
    const dev = process.env.ELECTRON_RENDERER_URL;
    if (dev && url.startsWith(dev)) return; // Vite reloads in dev
    e.preventDefault();
    log.warn('blocked navigation');
  });
  wc.on('will-attach-webview', (e) => e.preventDefault());
  wc.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
}

/**
 * Every web contents is locked down, and every permission is refused. Camera, microphone and
 * screen capture are allowed per window once sources and guests arrive.
 */
export function installGuards(log: Logger): void {
  app.on('web-contents-created', (_e, wc) => lockDown(wc, log));
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, _permission, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setDevicePermissionHandler(() => false);
}

/** In dev the page comes from Vite's server, so the (relaxed) CSP goes out as a header. */
export function installDevCsp(): void {
  const dev = process.env.ELECTRON_RENDERER_URL;
  if (!dev) return;
  const origin = new URL(dev).origin;
  const policy = devCsp(origin);
  session.defaultSession.webRequest.onHeadersReceived({ urls: [`${origin}/*`] }, (d, cb) => {
    cb({ responseHeaders: { ...d.responseHeaders, 'Content-Security-Policy': [policy] } });
  });
}
