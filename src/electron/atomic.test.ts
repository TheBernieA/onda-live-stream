import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanupTempFiles, writeJsonAtomic } from './atomic';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'onda-atomic-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('atomic writes', () => {
  it('writes complete files and cleans stale temp files', async () => {
    const f = join(dir, 'a.json');
    await writeJsonAtomic(f, { ok: 1 });
    expect(JSON.parse(await readFile(f, 'utf8'))).toEqual({ ok: 1 });
    await writeFile(join(dir, 'b.json.0b6c1a52-3e1f-4c2d-9a7e-5f4b3c2d1e0f.tmp'), 'half');
    await writeFile(join(dir, 'chromium.tmp'), 'not ours');
    expect(await cleanupTempFiles(dir)).toBe(1);
  });
});
