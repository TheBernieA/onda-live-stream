import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileResponse, parseRange } from './fileResponse';

describe('byte ranges', () => {
  it('parses ranges, suffixes and open ends', () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=50-500', 100)).toEqual({ start: 50, end: 99 });
  });

  it('rejects what can’t be served', () => {
    expect(parseRange('bytes=100-', 100)).toBe('invalid');
    expect(parseRange('bytes=-0', 100)).toBe('invalid');
    expect(parseRange('bytes=-', 100)).toBe('invalid');
    expect(parseRange('items=0-1', 100)).toBe('invalid');
  });

  it('serves a part of a file as 206, the whole as 200, a missing one as 404', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'onda-media-'));
    const file = join(dir, 'clip.mp4');
    writeFileSync(file, '0123456789');
    const part = await fileResponse(file, 'video/mp4', 'bytes=2-5');
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 2-5/10');
    expect(await part.text()).toBe('2345');
    const whole = await fileResponse(file, 'video/mp4', null);
    expect(whole.status).toBe(200);
    expect(await whole.text()).toBe('0123456789');
    expect((await fileResponse(join(dir, 'gone.mp4'), 'video/mp4', null)).status).toBe(404);
  });
});
