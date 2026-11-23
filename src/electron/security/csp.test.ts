import { describe, expect, it } from 'vitest';
import { devCsp, isSafeExternalUrl, PROD_CSP } from './csp';

describe('csp', () => {
  it('production allows scripts only from the app itself', () => {
    expect(PROD_CSP).toContain("script-src 'self';");
    expect(PROD_CSP).not.toContain('unsafe-eval');
    expect(PROD_CSP).toContain("object-src 'none'");
  });

  it('dev adds the dev server and its websocket', () => {
    const p = devCsp('http://localhost:5173');
    expect(p).toContain("script-src 'self' 'unsafe-inline' http://localhost:5173");
    expect(p).toContain('ws://localhost:5173');
  });

  it('opens only plain https links externally', () => {
    expect(isSafeExternalUrl('https://onda.app/help')).toBe(true);
    expect(isSafeExternalUrl('http://onda.app')).toBe(false);
    expect(isSafeExternalUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeExternalUrl('https://user:pw@evil.example')).toBe(false);
    expect(isSafeExternalUrl('not a url')).toBe(false);
  });
});
