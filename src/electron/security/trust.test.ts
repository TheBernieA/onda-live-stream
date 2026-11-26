import { describe, expect, it } from 'vitest';
import { isTrustedPageUrl } from './trust';

const bundle = 'onda://app/';

describe('trusted pages', () => {
  it('trusts the packaged bundle only', () => {
    expect(isTrustedPageUrl(`${bundle}studio/index.html`, undefined, bundle)).toBe(true);
    expect(isTrustedPageUrl('file:///tmp/evil.html', undefined, bundle)).toBe(false);
    expect(isTrustedPageUrl('onda://app.evil/x', undefined, bundle)).toBe(false);
    expect(isTrustedPageUrl('onda-media://item/x', undefined, bundle)).toBe(false);
    expect(isTrustedPageUrl('https://example.com/', undefined, bundle)).toBe(false);
    expect(isTrustedPageUrl(undefined, undefined, bundle)).toBe(false);
  });

  it('in development trusts the dev server, not look-alike hosts', () => {
    const dev = 'http://localhost:5173';
    expect(isTrustedPageUrl('http://localhost:5173/studio/index.html', dev, bundle)).toBe(true);
    expect(isTrustedPageUrl('http://localhost:51730/x', dev, bundle)).toBe(false);
    expect(isTrustedPageUrl(`${bundle}studio/index.html`, dev, bundle)).toBe(false);
  });
});
