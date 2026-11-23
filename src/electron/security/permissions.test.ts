import { describe, expect, it } from 'vitest';
import { grantPermission } from './permissions';

const ask = (permission: string, mediaTypes: string[] = [], trusted = true) =>
  grantPermission({ permission, trusted, mediaTypes });

describe('permissions', () => {
  it('lets Onda’s page use the microphone and pick an output device', () => {
    expect(ask('media', ['audio'])).toBe(true);
    expect(ask('speaker-selection')).toBe(true);
  });

  it('refuses the camera and screen until sources need them', () => {
    expect(ask('media', ['video'])).toBe(false);
    expect(ask('media', ['audio', 'video'])).toBe(false);
    expect(ask('media', [])).toBe(false);
    expect(ask('display-capture')).toBe(false);
  });

  it('refuses everything else, and everything to other pages', () => {
    for (const p of ['geolocation', 'notifications', 'clipboard-read', 'midi', 'hid'])
      expect(ask(p)).toBe(false);
    expect(ask('media', ['audio'], false)).toBe(false);
    expect(ask('speaker-selection', [], false)).toBe(false);
  });
});
