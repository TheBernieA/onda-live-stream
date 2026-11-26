import { randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';
import { z } from 'zod';
import { readJson, writeJsonAtomic } from '../atomic';
import { MEDIA_KINDS, mediaTypeOf, type MediaItem } from '../mediaTypes';

const EntrySchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(260),
  kind: z.enum(MEDIA_KINDS),
  path: z.string().min(1).max(4096),
  size: z.number().int().min(0),
});
type Entry = z.infer<typeof EntrySchema>;
const LibrarySchema = z.object({ items: z.array(EntrySchema).max(2000) });

/** Most files one import may add (a dropped folder's worth, not a whole drive). */
export const MAX_IMPORT = 100;

/**
 * The media a creator has imported: videos, sounds and pictures, by id. Files stay where they
 * are; the library remembers where. Pages only ever get ids (and play them through the
 * onda-media:// scheme, which serves nothing but files in here).
 */
export class MediaLibrary {
  private items: Entry[] | null = null;
  private changes: Promise<unknown> = Promise.resolve();

  constructor(private readonly file: string) {}

  private async load(): Promise<Entry[]> {
    if (!this.items) {
      const r = await readJson(this.file, LibrarySchema);
      this.items = r.status === 'ok' ? r.value.items : [];
    }
    return this.items;
  }

  /** Changes run one at a time and are saved as they happen. */
  private change<T>(fn: (items: Entry[]) => Promise<T>): Promise<T> {
    const next = this.changes
      .catch(() => undefined)
      .then(async () => {
        const result = await fn(await this.load());
        await writeJsonAtomic(this.file, { items: this.items });
        return result;
      });
    this.changes = next;
    return next;
  }

  async list(): Promise<MediaItem[]> {
    return (await this.load()).map(({ id, name, kind, size }) => ({ id, name, kind, size }));
  }

  /**
   * Add files by path: only media Onda can use, only real files, each once (adding a file
   * again returns the existing item).
   */
  add(paths: readonly string[]): Promise<MediaItem[]> {
    return this.change(async (items) => {
      const added: MediaItem[] = [];
      for (const path of paths.slice(0, MAX_IMPORT)) {
        const type = mediaTypeOf(path);
        if (!type || !isAbsolute(path)) continue;
        const existing = items.find((e) => e.path === path);
        if (existing) {
          added.push({
            id: existing.id,
            name: existing.name,
            kind: existing.kind,
            size: existing.size,
          });
          continue;
        }
        try {
          const st = await stat(path);
          if (!st.isFile()) continue;
          const entry: Entry = {
            id: randomUUID(),
            name: basename(path),
            kind: type.kind,
            path,
            size: st.size,
          };
          items.push(entry);
          added.push({ id: entry.id, name: entry.name, kind: entry.kind, size: entry.size });
        } catch {
          // Gone or unreadable: skip it.
        }
      }
      return added;
    });
  }

  remove(id: string): Promise<void> {
    return this.change((items) => {
      this.items = items.filter((e) => e.id !== id);
      return Promise.resolve();
    });
  }

  /** Where an item's file is, and how to serve it (null: not in the library). */
  async resolve(id: string): Promise<{ path: string; mime: string } | null> {
    const e = (await this.load()).find((x) => x.id === id);
    const type = e ? mediaTypeOf(e.path) : null;
    return e && type ? { path: e.path, mime: type.mime } : null;
  }
}
