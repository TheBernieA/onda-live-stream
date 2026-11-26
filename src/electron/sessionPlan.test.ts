import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { recordingFolder, toEngineDestination, type SessionDestination } from './sessionPlan';

const d = (platform: SessionDestination['platform'], url = ''): SessionDestination => ({
  id: 'x',
  platform,
  name: 'X',
  url,
  enabled: true,
});

describe('toEngineDestination', () => {
  it('YouTube and Facebook go by name (the engine knows their ingests)', () => {
    expect(toEngineDestination(d('youtube'))).toMatchObject({ kind: 'youtube', url: '' });
    expect(toEngineDestination(d('facebook'))).toMatchObject({ kind: 'facebook' });
  });
  it('Twitch uses its own server, or the usual ingest', () => {
    expect(toEngineDestination(d('twitch'))).toMatchObject({
      kind: 'custom',
      url: 'rtmp://live.twitch.tv/app',
    });
    expect(
      toEngineDestination(d('twitch', 'rtmp://lhr.contribute.live-video.net/app')),
    ).toMatchObject({
      url: 'rtmp://lhr.contribute.live-video.net/app',
    });
  });
  it('Kick and custom servers are RTMP(S) addresses; SRT is a direct link', () => {
    expect(toEngineDestination(d('kick', ' rtmps://k.example/app '))).toMatchObject({
      kind: 'custom',
      url: 'rtmps://k.example/app',
    });
    expect(toEngineDestination(d('srt', 'srt://10.0.0.2:9000'))).toMatchObject({
      kind: 'direct',
      url: 'srt://10.0.0.2:9000',
    });
  });
});

describe('recordingFolder', () => {
  it('uses the chosen folder, else Videos/Onda', () => {
    expect(recordingFolder('/tmp/rec', '/Users/me/Movies', join)).toBe('/tmp/rec');
    expect(recordingFolder(null, '/Users/me/Movies', join)).toBe('/Users/me/Movies/Onda');
  });
});
