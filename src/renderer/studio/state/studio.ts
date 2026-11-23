import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persisted } from '../lib/persisted';
import * as scenes from '../scenes/sceneModel';
import { ANCHORS, type LogoPlacement } from '../overlay/logoPlacement';
import { PLATFORM_IDS } from '../platforms/platforms';

const DestinationSchema = z.object({
  id: z.string().min(1).max(64),
  platform: z.enum(PLATFORM_IDS),
  name: z.string().min(1).max(60),
  /** Server address (Twitch, Kick, custom) or receiver (SRT/UDP); '' where Onda knows it. */
  url: z.string().max(500).prefault(''),
  enabled: z.boolean(),
  /** Use the studio's live title on this platform. */
  syncTitle: z.boolean(),
});
export type Destination = z.infer<typeof DestinationSchema>;

const SceneSchema = z.object({ id: z.string().min(1).max(64), name: z.string().min(1).max(40) });
export type Scene = z.infer<typeof SceneSchema>;

/** Logo files are kept small: they're saved with the studio and drawn on every frame. */
export const LOGO_MAX_BYTES = 1_500_000;

const LogoSchema = z.object({
  /** The image as a data: URL, or null for none yet. */
  src: z.string().max(2_100_000).startsWith('data:image/').nullable(),
  name: z.string().max(200),
  /** Height / width of the image. */
  aspect: z.number().positive().max(20),
  visible: z.boolean(),
  opacity: z.number().min(0.1).max(1),
  anchor: z.enum(ANCHORS).nullable(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  size: z.number().min(0.03).max(0.5),
  margin: z.number().min(0).max(0.1),
});
export type Logo = z.infer<typeof LogoSchema>;

const StudioSchema = z.object({
  title: z.string().max(500),
  destinations: z.array(DestinationSchema).max(8),
  scenes: z.array(SceneSchema).min(1).max(50),
  activeSceneId: z.string(),
  /** How Edit goes live in studio mode. */
  transition: z
    .object({ kind: z.enum(['cut', 'fade']), ms: z.number().int().min(100).max(3000) })
    .prefault({ kind: 'fade', ms: 300 }),
  logo: LogoSchema,
});
type Studio = z.infer<typeof StudioSchema>;

interface StudioState extends Studio {
  /** The scene being prepared in studio mode (not saved: Edit starts on what's live). */
  previewSceneId: string;
  /** Edit beside Live (not saved: Onda always opens in studio mode). */
  studioMode: boolean;
  setTitle: (title: string) => void;
  /** Add a destination (on); its id, for saving its stream key. */
  addDestination: (d: Omit<Destination, 'id' | 'enabled'>) => string;
  updateDestination: (id: string, patch: Partial<Omit<Destination, 'id'>>) => void;
  removeDestination: (id: string) => void;
  addScene: () => void;
  renameScene: (id: string, name: string) => void;
  removeScene: (id: string) => void;
  selectScene: (id: string) => void;
  setStudioMode: (on: boolean) => void;
  /** Send the Edit scene live (studio mode). */
  takeLive: () => void;
  setTransition: (t: Partial<Studio['transition']>) => void;
  setLogo: (patch: Partial<Logo>) => void;
  placeLogo: (p: LogoPlacement) => void;
}

const newId = (): string => crypto.randomUUID();

const firstScenes: Scene[] = [
  { id: newId(), name: 'Main' },
  { id: newId(), name: 'Starting soon' },
  { id: newId(), name: 'Be right back' },
];

export const useStudioStore = create<StudioState>()(
  persist(
    (set) => ({
      title: '',
      destinations: [],
      scenes: firstScenes,
      activeSceneId: firstScenes[0]?.id ?? '',
      previewSceneId: firstScenes[0]?.id ?? '',
      // Onda opens in studio mode: Edit beside Live (not saved, so every launch starts this way).
      studioMode: true,
      transition: { kind: 'fade', ms: 300 },
      logo: {
        src: null,
        name: '',
        aspect: 1,
        visible: true,
        opacity: 1,
        anchor: 'top-right',
        x: 0,
        y: 0,
        size: 0.1,
        margin: 0.025,
      },
      setTitle: (title) => set({ title }),
      addDestination: (d) => {
        const id = newId();
        set((s) => ({ destinations: [...s.destinations, { ...d, id, enabled: true }] }));
        return id;
      },
      updateDestination: (id, patch) =>
        set((s) => ({
          destinations: s.destinations.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        })),
      removeDestination: (id) =>
        set((s) => ({ destinations: s.destinations.filter((d) => d.id !== id) })),
      addScene: () =>
        set((s) => scenes.addScene(s, { id: newId(), name: `Scene ${s.scenes.length + 1}` })),
      renameScene: (id, name) =>
        set((s) => ({
          scenes: s.scenes.map((x) => (x.id === id ? { ...x, name: name.trim() || x.name } : x)),
        })),
      removeScene: (id) => set((s) => scenes.removeScene(s, id)),
      selectScene: (id) => set((s) => scenes.selectScene(s, id)),
      setStudioMode: (on) => set((s) => scenes.setStudioMode(s, on)),
      takeLive: () => set((s) => scenes.takeLive(s)),
      setTransition: (t) => set((s) => ({ transition: { ...s.transition, ...t } })),
      setLogo: (patch) => set((s) => ({ logo: { ...s.logo, ...patch } })),
      placeLogo: ({ anchor, x, y, size, margin }) =>
        set((s) => ({ logo: { ...s.logo, anchor, x, y, size, margin } })),
    }),
    persisted<StudioState, typeof StudioSchema>(
      'studio',
      StudioSchema,
      (s) => ({
        title: s.title,
        destinations: s.destinations,
        scenes: s.scenes,
        activeSceneId: s.activeSceneId,
        transition: s.transition,
        logo: s.logo,
      }),
      // Edit starts on what's live.
      (saved) => ({
        ...saved,
        ...scenes.normalizeScenes({
          ...saved,
          previewSceneId: saved.activeSceneId,
          studioMode: true,
        }),
      }),
    ),
  ),
);
