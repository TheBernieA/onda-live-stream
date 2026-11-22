import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanupTempFiles, writeJsonAtomic } from './atomic';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'beamline-atomic-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('atomic writes', () => {
  it('writes complete files and cleans stale temp files', async () => {
    const f = join(dir, 'a.json');
    await writeJsonAtomic(f, { ok: 1 });
    expect(JSON.parse(await readFile(f, 'utf8'))).toEqual({ ok: 1 });
    await writeFile(join(dir, 'b.json.tmp'), 'half');
    expect(await cleanupTempFiles(dir)).toBe(1);
  });
});
