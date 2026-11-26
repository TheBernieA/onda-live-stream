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
