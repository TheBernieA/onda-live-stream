/**
 * Content Security Policy for Onda's own pages (ported from Lampstand). Production is strict;
 * dev adds what Vite's hot reload needs (the inline React-refresh preamble and its websocket).
 */
export const PROD_CSP = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' compiles WebAssembly (the camera's segmentation model); not JS eval.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: onda-media:",
  "media-src 'self' blob: mediastream: onda-media:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

export function devCsp(devOrigin: string): string {
  const ws = devOrigin.replace(/^http/, 'ws');
  return [
    `default-src 'self' ${devOrigin}`,
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' ${devOrigin}`,
    `style-src 'self' 'unsafe-inline' ${devOrigin}`,
    `img-src 'self' data: blob: onda-media: ${devOrigin}`,
    "media-src 'self' blob: mediastream: onda-media:",
    `font-src 'self' ${devOrigin}`,
    `connect-src 'self' ${devOrigin} ${ws}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** Only https links may leave the app, and only to the OS browser. */
export function isSafeExternalUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
}
