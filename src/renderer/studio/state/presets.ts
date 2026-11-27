import type { PresetScope } from '../../../engine/audio/processingSchema';
import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  MAX_PRESETS,
  ProcessingPresetSchema,
  type ProcessingPreset,
} from '../../../engine/audio/processingSchema';
import { persisted } from '../lib/persisted';

const PresetsSchema = z.object({ presets: z.array(ProcessingPresetSchema).max(MAX_PRESETS) });

interface PresetsState {
  /** The creator's processing presets (channel window › Presets), saved on this computer. */
  presets: ProcessingPreset[];
  setPresets: (presets: ProcessingPreset[]) => void;
}

/** What a preset holds, in words. */
export const SCOPE_NAME: Record<PresetScope, string> = { all: 'Whole channel', eq: 'EQ only' };

export const usePresetsStore = create<PresetsState>()(
  persist(
    (set) => ({
      presets: [],
      setPresets: (presets) => set({ presets: presets.slice(0, MAX_PRESETS) }),
    }),
    persisted<PresetsState, typeof PresetsSchema>('presets', PresetsSchema, (s) => ({
      presets: s.presets,
    })),
  ),
);

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
