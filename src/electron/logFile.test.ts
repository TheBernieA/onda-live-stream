import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { consoleLogger } from '../engine/logger';
import { LogFile } from './logFile';

const at = () => new Date('2026-11-24T10:00:00.000Z');

describe('LogFile', () => {
  it('keeps lines from before it opened, stamps each, and never writes a key', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'onda-log-'));
    const file = new LogFile(1024 * 1024, at);
    const quiet = console.info;
    console.info = () => undefined;
    const log = consoleLogger('main', (l) => file.write(l));
    log.info('early');
    file.open(dir);
    log
      .child('session')
      .info('ffmpeg', { url: 'rtmps://a.rtmp.youtube.com/live2/abcd-efgh-ijkl-mnop' });
    console.info = quiet;
    await file.close();
    const text = readFileSync(join(dir, 'onda.log'), 'utf8');
    expect(text).toContain('2026-11-24T10:00:00.000Z [info] main: early');
    expect(text).toContain('main/session: ffmpeg');
    expect(text).not.toContain('abcd-efgh-ijkl-mnop');
  });

  it('starts a new file past its size, keeping one before it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'onda-log-'));
    const file = new LogFile(200, at);
    file.open(dir);
    for (let i = 0; i < 10; i++) file.write(`line ${i} ${'x'.repeat(40)}`);
    await file.close();
    expect(existsSync(join(dir, 'onda.1.log'))).toBe(true);
    expect(readFileSync(join(dir, 'onda.log'), 'utf8')).toContain('line 9');
  });
});
