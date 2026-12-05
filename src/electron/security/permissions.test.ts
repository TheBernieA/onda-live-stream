import { describe, expect, it } from 'vitest';
import { grantPermission } from './permissions';

const ask = (permission: string, mediaTypes: string[] = [], trusted = true) =>
  grantPermission({ permission, trusted, mediaTypes });

describe('permissions', () => {
  it('lets Onda’s page use microphones and cameras, and pick an output device', () => {
    expect(ask('media', ['audio'])).toBe(true);
    expect(ask('media', ['video'])).toBe(true);
    expect(ask('media', ['audio', 'video'])).toBe(true);
    expect(ask('speaker-selection')).toBe(true);
    // Desktop audio: main grants sound only, never the screen.
    expect(ask('display-capture')).toBe(true);
    // The Text panel's font picker lists installed fonts.
    expect(ask('local-fonts')).toBe(true);
  });

  it('lets Onda’s page put text on the clipboard, but never read it', () => {
    expect(ask('clipboard-sanitized-write')).toBe(true);
    expect(ask('clipboard-read')).toBe(false);
    expect(ask('clipboard-sanitized-write', [], false)).toBe(false);
  });

  it('refuses screen media and an empty ask', () => {
    expect(ask('media', [])).toBe(false);
    expect(ask('media', ['screen'])).toBe(false);
    expect(ask('display-capture', [], false)).toBe(false);
  });

  it('refuses everything else, and everything to other pages', () => {
    for (const p of ['geolocation', 'notifications', 'clipboard-read', 'midi', 'hid'])
      expect(ask(p)).toBe(false);
    expect(ask('media', ['audio'], false)).toBe(false);
    expect(ask('media', ['video'], false)).toBe(false);
    expect(ask('speaker-selection', [], false)).toBe(false);
    expect(ask('local-fonts', [], false)).toBe(false);
  });
});
