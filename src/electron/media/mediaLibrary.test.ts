import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MediaLibrary } from './mediaLibrary';

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'onda-lib-'));
  const files = {
    clip: join(dir, 'Intro.mp4'),
    song: join(dir, 'Lofi.mp3'),
    pic: join(dir, 'Banner.PNG'),
    doc: join(dir, 'notes.txt'),
    folder: join(dir, 'fake.mp4'),
  };
  writeFileSync(files.clip, 'video');
  writeFileSync(files.song, 'audio');
  writeFileSync(files.pic, 'image');
  writeFileSync(files.doc, 'text');
  mkdirSync(files.folder);
  return { dir, files, lib: new MediaLibrary(join(dir, 'library.json')) };
}

describe('media library', () => {
  it('adds media files with their kind, skipping everything else', async () => {
    const { files, lib } = setup();
    const added = await lib.add([
      files.clip,
      files.song,
      files.pic,
      files.doc,
      files.folder,
      'relative.mp4',
      join(files.clip, 'gone.mp4'),
    ]);
    expect(added.map((a) => [a.name, a.kind])).toEqual([
      ['Intro.mp4', 'video'],
      ['Lofi.mp3', 'audio'],
      ['Banner.PNG', 'image'],
    ]);
    expect(added[0]).not.toHaveProperty('path');
  });

  it('adds a file once, and remembers the library across restarts', async () => {
    const { dir, files, lib } = setup();
    const [first] = await lib.add([files.clip]);
    const [again] = await lib.add([files.clip]);
    expect(again?.id).toBe(first?.id);
    const reopened = new MediaLibrary(join(dir, 'library.json'));
    expect((await reopened.list()).map((i) => i.name)).toEqual(['Intro.mp4']);
  });

  it('serves only what is in it, and forgets what is removed', async () => {
    const { files, lib } = setup();
    const [song] = await lib.add([files.song]);
    expect(await lib.resolve(song?.id ?? '')).toEqual({ path: files.song, mime: 'audio/mpeg' });
    expect(await lib.resolve('not-an-id')).toBeNull();
    await lib.remove(song?.id ?? '');
    expect(await lib.resolve(song?.id ?? '')).toBeNull();
    expect(await lib.list()).toEqual([]);
  });
});
