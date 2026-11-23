import { createJSONStorage, type PersistOptions } from 'zustand/middleware';
import type { z } from 'zod';

/**
 * Persistence for a UI store (per-computer preferences in localStorage). What comes back is
 * checked against a schema; anything damaged or from an incompatible version is ignored and the
 * defaults are used, so a bad save can never break the studio.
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
      const parsed = schema.safeParse(saved);
      return parsed.success ? { ...current, ...restore(parsed.data) } : current;
    },
  };
}
