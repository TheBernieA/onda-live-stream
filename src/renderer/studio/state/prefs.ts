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

/** Solid accents for focus and selection (state colours stay fixed: red, green, amber). */
export const ACCENTS = {
  blue: { name: 'Signal blue', color: '#4c8dff' },
  graphite: { name: 'Graphite', color: '#c9c9cf' },
  violet: { name: 'Violet', color: '#8e7cf0' },
  amber: { name: 'Amber', color: '#e8a23a' },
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
  /** Put this camera on Live when Onda opens, if Live shows none. */
  onOpen: z.boolean().prefault(true),
});
const PrefsSchema = z.object({
  accent: z.enum(ACCENT_IDS),
  performance: S.performance,
  outputMode: S.outputMode,
  quality: S.quality,
  encoding: S.encoding,
  recordWhileStreaming: z.boolean(),
  /** Lighten the stream by itself when this computer can't keep up (StreamSettings.autoLighten). */
  autoLighten: z.boolean().prefault(false),
  /** How every meter in Onda reads and falls (audio/meterBallistics.ts). */
  meters: MetersSchema.prefault({ decay: 'fast', peak: 'sample' }),
  /** Where you listen (bus A): an output device id, or 'default'. */
  monitorDeviceId: z.string().min(1).max(300).prefault('default'),
  /** The Cameras panel's choices, for the next camera added. */
  camera: CameraPrefsSchema.prefault({
    deviceId: '',
    quality: '1080p',
    mirror: true,
    onOpen: true,
  }),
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
  setAutoLighten: (on: boolean) => void;
  setMeters: (m: Partial<Prefs['meters']>) => void;
  setMonitorDevice: (id: string) => void;
  setCamera: (c: Partial<Prefs['camera']>) => void;
}

const defaults = StreamSettingsSchema.parse({});

export const usePrefsStore = create<PrefsState>()(
  persist(
    (set) => ({
      accent: 'blue',
      performance: defaults.performance,
      outputMode: defaults.outputMode,
      quality: defaults.quality,
      encoding: defaults.encoding,
      recordWhileStreaming: defaults.recording.recordWhileStreaming,
      autoLighten: defaults.autoLighten,
      meters: { decay: 'fast', peak: 'sample' },
      monitorDeviceId: 'default',
      camera: { deviceId: '', quality: '1080p', mirror: true, onOpen: true },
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
      setAutoLighten: (autoLighten) => set({ autoLighten }),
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
      autoLighten: s.autoLighten,
      meters: s.meters,
      monitorDeviceId: s.monitorDeviceId,
      camera: s.camera,
    })),
  ),
);

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
