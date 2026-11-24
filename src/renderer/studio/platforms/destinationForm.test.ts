import { describe, expect, it } from 'vitest';
import { checkDestination, isDefaultName, type DestinationForm } from './destinationForm';

const yt: DestinationForm = {
  platform: 'youtube',
  name: 'YouTube',
  server: '',
  key: 'abcd-efgh-ijkl-mnop-qrst',
};

describe('destination form', () => {
  it('accepts a YouTube key; the server is YouTube’s own', () => {
    expect(checkDestination(yt, false)).toEqual({
      problems: {},
      server: '',
      key: 'abcd-efgh-ijkl-mnop-qrst',
    });
  });

  it('takes the key from a pasted stream address', () => {
    const r = checkDestination(
      { ...yt, key: ' rtmp://a.rtmp.youtube.com/live2/abcd-efgh-ijkl-mnop-qrst\n' },
      false,
    );
    expect(r.key).toBe('abcd-efgh-ijkl-mnop-qrst');
    expect(r.problems).toEqual({});
  });

  it('spots the server address pasted as the key, and implausible keys', () => {
    expect(
      checkDestination({ ...yt, key: 'rtmp://a.rtmp.youtube.com/live2' }, false).problems.key,
    ).toMatch(/server address/);
    expect(checkDestination({ ...yt, key: 'short' }, false).problems.key).toMatch(
      /doesn’t look like a YouTube/,
    );
  });

  it('needs a key unless one is saved (blank keeps it)', () => {
    expect(checkDestination({ ...yt, key: '' }, false).problems.key).toBeDefined();
    expect(checkDestination({ ...yt, key: '' }, true)).toMatchObject({ problems: {}, key: null });
  });

  it('needs a name', () => {
    expect(checkDestination({ ...yt, name: '  ' }, true).problems.name).toBeDefined();
  });

  it('needs an rtmp(s) server where each account has its own', () => {
    const kick: DestinationForm = {
      platform: 'kick',
      name: 'Kick',
      server: '',
      key: 'sk_us-west-2_abc123',
    };
    expect(checkDestination(kick, false).problems.server).toMatch(/Paste/);
    expect(
      checkDestination({ ...kick, server: 'https://kick.com' }, false).problems.server,
    ).toMatch(/rtmp/);
    expect(
      checkDestination(
        { ...kick, server: 'rtmps://fa723.global-contribute.live-video.net/app' },
        false,
      ).problems,
    ).toEqual({});
  });

  it('a direct link needs an srt:// or udp:// receiver and no key', () => {
    const srt: DestinationForm = {
      platform: 'srt',
      name: 'Studio PC',
      server: 'srt://192.168.1.20:9000',
      key: '',
    };
    expect(checkDestination(srt, false)).toEqual({
      problems: {},
      server: 'srt://192.168.1.20:9000',
      key: null,
    });
    expect(checkDestination({ ...srt, server: 'rtmp://x' }, false).problems.server).toMatch(/srt:/);
  });
});

describe('isDefaultName', () => {
  it('Onda’s own names give way to the channel’s; typed names stay', () => {
    expect(isDefaultName('YouTube', 'YouTube')).toBe(true);
    expect(isDefaultName(' YouTube 2 ', 'YouTube')).toBe(true);
    expect(isDefaultName('', 'YouTube')).toBe(true);
    expect(isDefaultName('YouTube Church', 'YouTube')).toBe(false);
    expect(isDefaultName('My channel', 'YouTube')).toBe(false);
  });
});
