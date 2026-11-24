import { createJSONStorage, type PersistOptions } from 'zustand/middleware';
import type { z } from 'zod';
import { salvage } from './salvage';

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
    storage: createJSONStorage(() => localStorage),
    partialize: pick,
    merge: (saved, current) => {
      // A field that can't be kept takes what the store would have without a save.
      const kept = salvage(schema, saved, pick(current));
      return kept === undefined ? current : { ...current, ...restore(kept as z.infer<S>) };
    },
  };
}
