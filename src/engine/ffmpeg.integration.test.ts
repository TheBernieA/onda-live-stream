import { describe, expect, it } from 'vitest';
import { findFfmpeg, hasGoodTls, probeEncoders, probeProtocols } from './ffmpeg';

// Runs the real ffmpeg (resources/ffmpeg/<platform>-<arch>, BEAMLINE_FFMPEG or a system one).
// Skipped where there is none.
const ffmpeg = findFfmpeg();

describe.skipIf(!ffmpeg)('the ffmpeg Beamline uses', () => {
  it('can stream securely (a Mac build without a TLS library stalls on RTMPS)', () => {
    expect(hasGoodTls(ffmpeg!)).toBe(true);
  });
  it('can send RTMP(S), and says whether it has SRT', async () => {
    const protocols = await probeProtocols(ffmpeg!);
    expect(protocols).toEqual(expect.arrayContaining(['rtmp', 'rtmps']));
  });
  it('has at least one H.264 encoder that really works here (x264 always)', async () => {
    const working = await probeEncoders(ffmpeg!);
    expect(working).toContain('libx264');
    if (process.platform === 'darwin') expect(working).toContain('h264_videotoolbox');
  }, 30_000);
});
