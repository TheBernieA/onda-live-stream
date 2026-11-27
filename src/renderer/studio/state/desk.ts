import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deskProfiles } from '../../../engine/audio/desk';
import { DeskProfileSchema, type DeskProfile } from '../../../engine/audio/deskSchema';
import type { DeskTargetArg } from '../contract';
import { persisted } from '../lib/persisted';

/** The desk profile a new studio (and a forgotten profile) starts with. */
export const DEFAULT_DESK_PROFILE = 'behringer-xair';

const DeskSchema = z.object({
  enabled: z.boolean(),
  profile: z.string().max(60),
  host: z
    .string()
    .max(253)
    .regex(/^[A-Za-z0-9.:\-[\]]*$/),
  port: z.number().int().min(0).max(65_535),
  custom: z.array(DeskProfileSchema).max(20),
});
type DeskPrefs = z.infer<typeof DeskSchema>;

interface DeskState extends DeskPrefs {
  set: (patch: Partial<DeskPrefs>) => void;
}

/** The sound desk (Settings › Audio › Sound desk): which one, where, and imported profiles. */
export const useDeskStore = create<DeskState>()(
  persist(
    (set) => ({
      enabled: false,
      profile: DEFAULT_DESK_PROFILE,
      host: '',
      port: 0,
      custom: [],
      set: (patch) => set(patch),
    }),
    persisted<DeskState, typeof DeskSchema>('desk', DeskSchema, (s) => ({
      enabled: s.enabled,
      profile: s.profile,
      host: s.host,
      port: s.port,
      custom: s.custom,
    })),
  ),
);

/** The chosen profile (null: none, or it was removed). */
export function deskProfileOf(s: Pick<DeskPrefs, 'profile' | 'custom'>): DeskProfile | null {
  return deskProfiles(s.custom).find((p) => p.id === s.profile) ?? null;
}

/** Where the desk is and how to speak to it, or null if it isn't set up. */
export function deskTarget(): DeskTargetArg | null {
  const s = useDeskStore.getState();
  const profile = deskProfileOf(s);
  return s.enabled && s.host && profile ? { profile, host: s.host, port: s.port } : null;
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
