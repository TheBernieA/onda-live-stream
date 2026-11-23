import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_ENCODING,
  StreamSettingsSchema,
  type Encoding,
  type StreamSettings,
} from '../../../engine/types';
import { CAMERA_QUALITIES } from '../lib/cameraPool';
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
const MetersSchema = z.object({
  decay: z.enum(['fast', 'medium', 'slow']),
  peak: z.enum(['sample', 'true']),
});
const CameraPrefsSchema = z.object({
  /** The camera last chosen in the Cameras panel ('' = the first one). */
  deviceId: z.string().max(300),
  quality: z.enum(CAMERA_QUALITIES),
  mirror: z.boolean(),
});
const PrefsSchema = z.object({
  accent: z.enum(ACCENT_IDS),
  performance: S.performance,
  outputMode: S.outputMode,
  quality: S.quality,
  encoding: S.encoding,
  recordWhileStreaming: z.boolean(),
  /** How every meter in Onda reads and falls (audio/meterBallistics.ts). */
  meters: MetersSchema.prefault({ decay: 'fast', peak: 'sample' }),
  /** Where you listen (bus A): an output device id, or 'default'. */
  monitorDeviceId: z.string().min(1).max(300).prefault('default'),
  /** The Cameras panel's choices, for the next camera added. */
  camera: CameraPrefsSchema.prefault({ deviceId: '', quality: '1080p', mirror: true }),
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
  setMeters: (m: Partial<Prefs['meters']>) => void;
  setMonitorDevice: (id: string) => void;
  setCamera: (c: Partial<Prefs['camera']>) => void;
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
      meters: { decay: 'fast', peak: 'sample' },
      monitorDeviceId: 'default',
      camera: { deviceId: '', quality: '1080p', mirror: true },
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
      setMeters: (m) => set((s) => ({ meters: { ...s.meters, ...m } })),
      setMonitorDevice: (monitorDeviceId) => set({ monitorDeviceId }),
      setCamera: (c) => set((s) => ({ camera: { ...s.camera, ...c } })),
    }),
    persisted<PrefsState, typeof PrefsSchema>('prefs', PrefsSchema, (s) => ({
      accent: s.accent,
      performance: s.performance,
      outputMode: s.outputMode,
      quality: s.quality,
      encoding: s.encoding,
      recordWhileStreaming: s.recordWhileStreaming,
      meters: s.meters,
      monitorDeviceId: s.monitorDeviceId,
      camera: s.camera,
    })),
  ),
);
