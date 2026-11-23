import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_ENCODING,
  StreamSettingsSchema,
  type Encoding,
  type StreamSettings,
} from '../../../engine/types';
import { persisted } from '../lib/persisted';

export const ACCENTS = {
  wave: { name: 'Wave', from: '#7c6cff', to: '#22d3ee' },
  aurora: { name: 'Aurora', from: '#e879f9', to: '#8b5cf6' },
  ember: { name: 'Ember', from: '#fb923c', to: '#f43f5e' },
  mint: { name: 'Mint', from: '#34d399', to: '#06b6d4' },
} as const;
export type AccentId = keyof typeof ACCENTS;
const ACCENT_IDS = Object.keys(ACCENTS) as [AccentId, ...AccentId[]];

const S = StreamSettingsSchema.shape;
const PrefsSchema = z.object({
  accent: z.enum(ACCENT_IDS),
  performance: S.performance,
  outputMode: S.outputMode,
  quality: S.quality,
  encoding: S.encoding,
  recordWhileStreaming: z.boolean(),
});
type Prefs = z.infer<typeof PrefsSchema>;

/**
 * Studio preferences. The stream settings here use the engine's own schema; they move into the
 * main process's settings store with the session (roadmap step 2), which hands them to ffmpeg.
 */
interface PrefsState extends Prefs {
  setAccent: (accent: AccentId) => void;
  setPerformance: (p: StreamSettings['performance']) => void;
  setOutputMode: (m: StreamSettings['outputMode']) => void;
  setQuality: (q: Partial<StreamSettings['quality']>) => void;
  setEncoding: (e: Partial<Encoding>) => void;
  resetEncoding: () => void;
  setRecordWhileStreaming: (on: boolean) => void;
}

const defaults = StreamSettingsSchema.parse({});

export const usePrefsStore = create<PrefsState>()(
  persist(
    (set) => ({
      accent: 'wave',
      performance: defaults.performance,
      outputMode: defaults.outputMode,
      quality: defaults.quality,
      encoding: defaults.encoding,
      recordWhileStreaming: defaults.recording.recordWhileStreaming,
      setAccent: (accent) => set({ accent }),
      setPerformance: (performance) => set({ performance }),
      setOutputMode: (outputMode) => set({ outputMode }),
      setQuality: (q) => set((s) => ({ quality: { ...s.quality, ...q } })),
      setEncoding: (e) => set((s) => ({ encoding: { ...s.encoding, ...e } })),
      resetEncoding: () =>
        set((s) => ({
          encoding: { ...DEFAULT_ENCODING, audioEncoder: s.encoding.audioEncoder },
        })),
      setRecordWhileStreaming: (recordWhileStreaming) => set({ recordWhileStreaming }),
    }),
    persisted<PrefsState, typeof PrefsSchema>('prefs', PrefsSchema, (s) => ({
      accent: s.accent,
      performance: s.performance,
      outputMode: s.outputMode,
      quality: s.quality,
      encoding: s.encoding,
      recordWhileStreaming: s.recordWhileStreaming,
    })),
  ),
);
