import { protocol } from 'electron';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileResponse } from './media/fileResponse';
import { MEDIA_SCHEME } from './mediaTypes';

/**
 * The packaged studio is served from `onda://app/…` rather than file://, as Electron advises:
 * a real origin for 'self' in the CSP, and fetch() works (the segmentation model and its
 * WebAssembly are fetched; file:// pages can't fetch). Only files inside the bundle are served.
 */
export const APP_SCHEME = 'onda';
export const APP_ORIGIN = `${APP_SCHEME}://app`;

/** Both custom schemes, registered once, before `app.ready`. */
export function registerSchemes(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true },
    },
    {
      // Media streams and seeks like any web media; CORS-capable so the stream window's sound
      // mix (WebAudio) may hear it (the handler only allows Onda's own origins).
      scheme: MEDIA_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        stream: true,
        supportFetchAPI: true,
        corsEnabled: true,
      },
    },
  ]);
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.wasm': 'application/wasm',
  '.tflite': 'application/octet-stream',
  // MediaPipe task bundles (Follow me's pose model).
  '.task': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

/**
 * The bundle file an `onda://app/<path>` URL names, or null when it isn't one we serve (outside
 * the bundle, or a type not on the list).
 */
export function appFileFor(root: string, url: string): { path: string; type: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== `${APP_SCHEME}:` || u.hostname !== 'app') return null;
  let pathname: string;
  try {
    pathname = decodeURIComponent(u.pathname);
  } catch {
    return null;
  }
  // Backslashes are separators on Windows and NUL ends a path: never part of a bundle path.
  if (/[\\\0]/.test(pathname)) return null;
  const base = resolve(root);
  const path = resolve(join(base, pathname));
  const rel = relative(base, path);
  // Outside the bundle (or on another drive, on Windows): refused.
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
  const type = TYPES[extname(path).toLowerCase()];
  return type ? { path, type } : null;
}

export function handleAppScheme(root: string): void {
  protocol.handle(APP_SCHEME, async (req) => {
    const file = appFileFor(root, req.url);
    if (!file) return new Response('Not found', { status: 404 });
    try {
      return await fileResponse(file.path, file.type, req.headers.get('range'));
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}
