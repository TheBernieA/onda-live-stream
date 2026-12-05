import { app, session, shell, type WebContents, type WebPreferences } from 'electron';
import { devCsp, isSafeExternalUrl } from './csp';
import { grantPermission } from './permissions';
import type { Logger } from '../../engine/logger';

/**
 * Hardened webPreferences for every window (ported from Lampstand). `preload: null` for a page
 * that needs none (the splash); `extra` adds to them (e.g. no JavaScript at all).
 */
export function secureWebPreferences(
  preload: string | null,
  extra: Partial<WebPreferences> = {},
): WebPreferences {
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
    ...(preload ? { preload } : {}),
    ...extra,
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
 * Every web contents is locked down. Permissions follow `grantPermission` (Onda's own page,
 * sound only for now); device access (USB, HID, serial) is always refused.
 */
export function installGuards(
  log: Logger,
  isTrustedUrl: (url: string | undefined) => boolean,
): void {
  app.on('web-contents-created', (_e, wc) => lockDown(wc, log));
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, permission, cb, details) => {
    const mediaTypes = 'mediaTypes' in details ? (details.mediaTypes ?? []) : [];
    cb(grantPermission({ permission, trusted: isTrustedUrl(details.requestingUrl), mediaTypes }));
  });
  ses.setPermissionCheckHandler((_wc, permission, _origin, details) =>
    grantPermission({
      permission,
      trusted: isTrustedUrl(details.requestingUrl),
      mediaTypes: details.mediaType ? [details.mediaType] : [],
    }),
  );
  ses.setDevicePermissionHandler(() => false);
  // Desktop audio: Onda's own pages get the computer's sound (loopback), never the screen.
  ses.setDisplayMediaRequestHandler((request, callback) => {
    const frame = request.frame;
    if (!frame || !isTrustedUrl(frame.url) || !request.audioRequested) {
      callback(null);
      return;
    }
    // Chromium wants a picture with the sound: the asking page itself (the page drops it at
    // once), so Onda never needs screen recording access.
    callback({ video: frame, audio: 'loopback' });
  });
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
