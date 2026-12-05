import { inStreamWindow } from './streamWindow';
import type { PersistOptions, PersistStorage, StorageValue } from 'zustand/middleware';
import type { z } from 'zod';
import { salvage } from './salvage';

/** Saves wait this long, so a burst of changes is written once. */
const SAVE_AFTER_MS = 400;

const pending = new Map<string, unknown>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  for (const [key, value] of pending) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Full or unavailable: the next change tries again.
    }
  }
  pending.clear();
}

// Closing or reloading the window writes what's waiting.
if (!inStreamWindow && typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
  window.addEventListener('beforeunload', flush);
}

/**
 * localStorage, written a moment later: zustand saves the whole store on every change, and the
 * studio's store holds the logo (a data URL up to 2 MB), every scene and item. Serialising and
 * writing that on each title keystroke or slider step cost milliseconds on the studio's main
 * thread; now a burst of changes is written once. Reads see what's waiting.
 */
function laterStorage<S>(): PersistStorage<S> {
  return {
    getItem: (key) => {
      if (pending.has(key)) return pending.get(key) as StorageValue<S>;
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? null : (JSON.parse(raw) as StorageValue<S>);
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      pending.set(key, value);
      timer ??= setTimeout(flush, SAVE_AFTER_MS);
    },
    removeItem: (key) => {
      pending.delete(key);
      localStorage.removeItem(key);
    },
  };
}

/** The stream window shares the studio's storage (same origin) but never reads or writes it. */
function noStorage<S>(): PersistStorage<S> {
  return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
}

/**
 * Persistence for a UI store (per-computer preferences in localStorage). What comes back is
 * checked against a schema. A damaged part (a bad item, a value out of range, something from an
 * older version) is dropped or takes its default and the rest is kept (lib/salvage.ts); only
 * when nothing usable is left do the defaults return. A bad save can never break the studio.
 */
export function persisted<T, S extends z.ZodType>(
  name: string,
  schema: S,
  pick: (state: T) => z.infer<S>,
  restore: (saved: z.infer<S>) => Partial<T> = (saved) => saved as Partial<T>,
): PersistOptions<T, z.infer<S>> {
  return {
    name: `onda.${name}`,
    version: 1,
    // The stream window gets its state from the studio and keeps it in memory only.
    storage: inStreamWindow ? noStorage() : laterStorage(),
    partialize: pick,
    merge: (saved, current) => {
      // A field that can't be kept takes what the store would have without a save.
      const kept = salvage(schema, saved, pick(current));
      return kept === undefined ? current : { ...current, ...restore(kept as z.infer<S>) };
    },
  };
}
