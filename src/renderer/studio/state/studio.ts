import type { Scene } from '../scenes/sceneModel';
import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persisted } from '../lib/persisted';
import * as items from '../scenes/sceneItems';
import { SceneItemSchema, type SceneItem } from '../scenes/sceneItems';
import * as scenes from '../scenes/sceneModel';
import * as bgs from '../backgrounds/sceneBackground';
import { SceneBackgroundSchema, type SceneBackground } from '../backgrounds/sceneBackground';
import * as liveView from '../scenes/liveView';
import type { LiveView } from '../scenes/liveView';
import { ANCHORS, type LogoPlacement } from '../overlay/logoPlacement';
import { PLATFORM_IDS } from '../platforms/platforms';
import { BROADCAST_LATENCY, BROADCAST_PRIVACY } from '../contract';

const DestinationSchema = z.object({
  id: z.string().min(1).max(64),
  platform: z.enum(PLATFORM_IDS),
  name: z.string().min(1).max(60),
  /** Server address (Twitch, Kick, custom) or receiver (SRT/UDP); '' where Onda knows it. */
  url: z.string().max(500).prefault(''),
  enabled: z.boolean(),
  /** Use the studio's live title on this platform. */
  syncTitle: z.boolean(),
  /** YouTube: who can watch the events Onda makes on this channel, and how far behind live. */
  privacy: z.enum(BROADCAST_PRIVACY).prefault('public'),
  latency: z.enum(BROADCAST_LATENCY).prefault('low'),
  /** Facebook: the Page Onda makes the live video on (no key needed). */
  page: z.object({ id: z.string().min(1).max(64), name: z.string().max(200) }).optional(),
});
export type Destination = z.infer<typeof DestinationSchema>;

const SceneSchema: z.ZodType<Scene> = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(40),
});
// One Scene type (scenes/sceneModel.ts); the schema checks a saved one has that shape.
export type { Scene };

/** Logo files are kept small: they're saved with the studio and drawn on every frame. */
export const LOGO_MAX_BYTES = 1_500_000;

export const LogoSchema = z.object({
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
  /** The stream's description and thumbnail (a library picture), set once for every channel. */
  description: z.string().max(5000).prefault(''),
  thumbnailId: z.string().max(64).nullable().prefault(null),
  /** Where the stream goes (each with its own privacy and delay on YouTube). */
  destinations: z.array(DestinationSchema).max(8),
  scenes: z.array(SceneSchema).min(1).max(scenes.MAX_SCENES),
  activeSceneId: z.string(),
  /** How Edit goes live in studio mode. */
  transition: z
    .object({ kind: z.enum(['cut', 'fade']), ms: z.number().int().min(100).max(3000) })
    .prefault({ kind: 'fade', ms: 300 }),
  logo: LogoSchema,
  /** What each scene shows (cameras, media and text), by scene id. */
  items: z.record(z.string().max(64), z.array(SceneItemSchema).max(100)).prefault({}),
  /** What fills each scene behind its items, by scene id (none if absent). */
  backgrounds: z.record(z.string().max(64), SceneBackgroundSchema).prefault({}),
});
type Studio = z.infer<typeof StudioSchema>;

interface StudioState extends Studio {
  /** The scene being prepared in studio mode (not saved: Edit starts on what's live). */
  previewSceneId: string;
  /** Edit beside Live (not saved: Onda always opens in studio mode). */
  studioMode: boolean;
  /** Live's copy of its scene in studio mode (scenes/liveView.ts); null outside studio mode. */
  live: LiveView | null;
  setTitle: (title: string) => void;
  setDescription: (description: string) => void;
  setThumbnail: (mediaId: string | null) => void;
  /** Add an item to the Edit scene (studio mode) or the Live one; its scene's id. */
  addItem: (to: scenes.StageTarget, item: SceneItem) => string;
  updateItem: (sceneId: string, id: string, patch: Partial<SceneItem>) => void;
  removeItem: (sceneId: string, id: string) => void;
  raiseItem: (sceneId: string, id: string) => void;
  lowerItem: (sceneId: string, id: string) => void;
  /** Move an item to `index` in its scene's back-to-front order. */
  moveItem: (sceneId: string, id: string, index: number) => void;
  /** Put one item, as it is in Edit, on Live now (when Live shows its scene). */
  putOnLive: (sceneId: string, id: string) => void;
  /** Copy an item just in front of it; the copy's id. */
  duplicateItem: (sceneId: string, id: string) => string;
  /** A file left the media library. */
  removeMedia: (mediaId: string) => void;
  /** Set the background of these scenes. */
  setBackground: (sceneIds: readonly string[], bg: SceneBackground) => void;
  /** Add a destination (on); its id, for saving its stream key. */
  addDestination: (
    d: Omit<Destination, 'id' | 'enabled' | 'privacy' | 'latency'> &
      Partial<Pick<Destination, 'privacy' | 'latency'>>,
  ) => string;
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
    (set, get) => ({
      title: '',
      description: '',
      thumbnailId: null,
      destinations: [],
      scenes: firstScenes,
      activeSceneId: firstScenes[0]?.id ?? '',
      previewSceneId: firstScenes[0]?.id ?? '',
      // Onda opens in studio mode: Edit beside Live (not saved, so every launch starts this way).
      studioMode: true,
      live: { sceneId: firstScenes[0]?.id ?? '', items: [], background: null, take: 0 },
      transition: { kind: 'fade', ms: 300 },
      items: {},
      backgrounds: {},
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
      setDescription: (description) => set({ description }),
      setThumbnail: (thumbnailId) => set({ thumbnailId }),
      addDestination: (d) => {
        const id = newId();
        set((s) => ({
          destinations: [
            ...s.destinations,
            { privacy: 'public', latency: 'low', ...d, id, enabled: true },
          ],
        }));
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
      removeScene: (id) =>
        set((s) => {
          const next = scenes.removeScene(s, id);
          if (next === s) return s;
          const rest = {
            items: items.dropScene(s.items, id),
            backgrounds: bgs.withoutScene(s.backgrounds, id),
          };
          // Live's scene was deleted: Live shows the scene that took over.
          const live =
            s.live && s.live.sceneId === id
              ? liveView.captureLive(
                  next.activeSceneId,
                  rest.items,
                  rest.backgrounds,
                  s.live.take + 1,
                )
              : s.live;
          return { ...next, ...rest, live };
        }),
      addItem: (to, item) => {
        const s = get();
        const sceneId = scenes.sceneFor(s, to);
        set({
          items: items.addItem(s.items, sceneId, item),
          // "Go live" puts it on Live at once; "Preview" waits for the next send.
          live: to === 'live' ? liveView.addToLive(s.live, sceneId, item) : s.live,
        });
        return sceneId;
      },
      updateItem: (sceneId, id, patch) =>
        set((s) => ({
          items: items.updateItem(s.items, sceneId, id, patch),
          live: liveView.followFact(s.live, sceneId, id, patch),
        })),
      // Off Live too when Live shows that scene: a removed sound kept playing on Live (and in the
      // stream) with no row left in Sources to stop it.
      removeItem: (sceneId, id) =>
        set((s) => ({
          items: items.removeItem(s.items, sceneId, id),
          live:
            s.live?.sceneId === sceneId && s.live.items.some((i) => i.id === id)
              ? { ...s.live, items: s.live.items.filter((i) => i.id !== id) }
              : s.live,
        })),
      raiseItem: (sceneId, id) => set((s) => ({ items: items.raiseItem(s.items, sceneId, id) })),
      lowerItem: (sceneId, id) => set((s) => ({ items: items.lowerItem(s.items, sceneId, id) })),
      moveItem: (sceneId, id, index) =>
        set((s) => ({ items: items.moveItem(s.items, sceneId, id, index) })),
      putOnLive: (sceneId, id) =>
        set((s) => {
          const item = s.items[sceneId]?.find((it) => it.id === id);
          return item ? { live: liveView.putOnLive(s.live, sceneId, item) } : s;
        }),
      duplicateItem: (sceneId, id) => {
        const copy = newId();
        set((s) => ({ items: items.duplicateItem(s.items, sceneId, id, copy) }));
        return copy;
      },
      removeMedia: (mediaId) =>
        set((s) => ({
          items: items.removeMedia(s.items, mediaId),
          backgrounds: bgs.withoutMedia(s.backgrounds, mediaId),
          live: liveView.liveWithoutMedia(s.live, mediaId),
          thumbnailId: s.thumbnailId === mediaId ? null : s.thumbnailId,
        })),
      setBackground: (sceneIds, bg) =>
        set((s) => ({ backgrounds: bgs.setBackground(s.backgrounds, sceneIds, bg) })),
      selectScene: (id) => set((s) => scenes.selectScene(s, id)),
      setStudioMode: (on) =>
        set((s) => {
          const next = scenes.setStudioMode(s, on);
          return {
            ...next,
            live: on
              ? liveView.captureLive(
                  next.activeSceneId,
                  s.items,
                  s.backgrounds,
                  (s.live?.take ?? 0) + 1,
                )
              : null,
          };
        }),
      takeLive: () =>
        set((s) => {
          const next = scenes.takeLive(s);
          if (next === s && !s.studioMode) return s;
          return {
            ...next,
            live: liveView.captureLive(
              next.activeSceneId,
              s.items,
              s.backgrounds,
              (s.live?.take ?? 0) + 1,
            ),
          };
        }),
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
        description: s.description,
        thumbnailId: s.thumbnailId,
        destinations: s.destinations,
        scenes: s.scenes,
        activeSceneId: s.activeSceneId,
        transition: s.transition,
        logo: s.logo,
        items: s.items,
        backgrounds: s.backgrounds,
      }),
      // Edit starts on what's live, and Live shows that scene as saved.
      (saved) => {
        const sceneState = scenes.normalizeScenes({
          ...saved,
          previewSceneId: saved.activeSceneId,
          studioMode: true,
        });
        return {
          ...saved,
          ...sceneState,
          live: liveView.captureLive(sceneState.activeSceneId, saved.items, saved.backgrounds, 0),
        };
      },
    ),
  ),
);

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
