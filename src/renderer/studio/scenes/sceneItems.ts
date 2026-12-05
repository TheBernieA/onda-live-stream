import { withoutKey } from '../lib/records';
import { z } from 'zod';
import { CameraEffectSchema, DEFAULT_EFFECT } from '../effects/effect';
import { CAMERA_QUALITIES } from '../lib/cameraPool';
import { ANCHORS } from '../overlay/logoPlacement';
import { TEXT_MOTIONS } from '../text/motion';
import { TEXT_ALIGNS, TEXT_LOOKS, TEXT_TEMPLATES, TEXT_WEIGHTS } from '../text/templates';
import { VIS_STYLES } from '../visualizer/visualizer';
import { SHOT_SIZES } from '../follow/framing';

/**
 * What a scene shows: cameras, media (pictures and videos from the library) and text, each in a box on
 * the picture. Placement is the logo's model (overlay/logoPlacement.ts): pinned to one of nine
 * spots, or placed freely, with a width.
 */
const PlacementSchema = z.object({
  anchor: z.enum(ANCHORS).nullable(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  size: z.number().min(0.03).max(1),
  margin: z.number().min(0).max(0.1),
});

const base = {
  id: z.string().min(1).max(64),
  placement: PlacementSchema,
  visible: z.boolean(),
  /** Can't be moved or resized on the picture (so a click never knocks it out of place). */
  locked: z.boolean().optional(),
  /** The creator's own name for it in lists ('' or absent: named after what it shows). */
  label: z.string().max(80).optional(),
};

export const MediaSceneItemSchema = z.object({
  ...base,
  type: z.literal('media'),
  mediaId: z.string().min(1).max(64),
  /** Audio has no picture: it plays (and goes into the stream) but draws nothing. */
  kind: z.enum(['video', 'image', 'audio']),
  name: z.string().max(260),
  /** Height / width (updated once the file is loaded). */
  aspect: z.number().positive().max(20),
  loop: z.boolean(),
  muted: z.boolean(),
});

/** A text item's style fields (the schema's defaults: what an older save without them loads as). */
export const TEXT_STYLE_DEFAULTS = {
  font: '',
  motion: 'none',
  color: '',
  align: 'center',
  weight: 'bold',
  look: 'shadow',
} as const;

export const TextSceneItemSchema = z.object({
  ...base,
  type: z.literal('text'),
  template: z.enum(TEXT_TEMPLATES),
  title: z.string().max(300),
  subtitle: z.string().max(120),
  /** The bar's colour; '' follows the studio's accent. */
  accent: z.string().max(20),
  /** Scrolling speed for marquees (1 = normal). */
  speed: z.number().min(0.25).max(4),
  /** '' (the template's), a preset, or `local:<family>` (text/fonts.ts). */
  font: z.string().max(120).default(TEXT_STYLE_DEFAULTS.font),
  /** How it comes on and goes off (text/motion.ts). */
  motion: z.enum(TEXT_MOTIONS).default(TEXT_STYLE_DEFAULTS.motion),
  /** Custom text: the words' colour ('' white), alignment, weight and look. */
  color: z.string().max(20).default(TEXT_STYLE_DEFAULTS.color),
  align: z.enum(TEXT_ALIGNS).default(TEXT_STYLE_DEFAULTS.align),
  weight: z.enum(TEXT_WEIGHTS).default(TEXT_STYLE_DEFAULTS.weight),
  look: z.enum(TEXT_LOOKS).default(TEXT_STYLE_DEFAULTS.look),
});

export const CameraSceneItemSchema = z.object({
  ...base,
  type: z.literal('camera'),
  deviceId: z.string().min(1).max(300),
  /** The camera's name when it was added (shown if it isn't plugged in). */
  name: z.string().max(260),
  quality: z.enum(CAMERA_QUALITIES),
  /** Shown flipped, like a mirror (natural for a face camera). */
  mirror: z.boolean(),
  /** Height / width (updated once the camera's picture arrives). */
  aspect: z.number().positive().max(20),
  /** Background effect: blur, remove, green screen (effects/effect.ts). */
  effect: CameraEffectSchema.prefault(DEFAULT_EFFECT),
  /** Follow me: keep the person framed (follow/), at this shot size. Absent: off. */
  follow: z.object({ on: z.boolean(), size: z.enum(SHOT_SIZES) }).optional(),
});

export const VisualizerSceneItemSchema = z.object({
  ...base,
  type: z.literal('visualizer'),
  /** What it follows: 'master' or a mixer channel's id. */
  source: z.string().min(1).max(64),
  style: z.enum(VIS_STYLES),
  /** '' white. */
  color: z.string().max(20),
  /** How many bars (bars, mirrored, circle). */
  bars: z.number().int().min(8).max(96),
  /** Lifts quiet sound (1 = as is). */
  sensitivity: z.number().min(0.5).max(4),
});

export const SceneItemSchema = z.discriminatedUnion('type', [
  MediaSceneItemSchema,
  TextSceneItemSchema,
  CameraSceneItemSchema,
  VisualizerSceneItemSchema,
]);
export type VisualizerSceneItem = z.infer<typeof VisualizerSceneItemSchema>;
export type CameraSceneItem = z.infer<typeof CameraSceneItemSchema>;
export type MediaSceneItem = z.infer<typeof MediaSceneItemSchema>;
export type TextSceneItem = z.infer<typeof TextSceneItemSchema>;
export type SceneItem = z.infer<typeof SceneItemSchema>;
export type Placement = z.infer<typeof PlacementSchema>;

/** Shapes an item may have (height / width), as its schema allows. */
export const clampAspect = (a: number): number => Math.min(20, Math.max(0.05, a));

/** Items per scene id, back to front. */
export type SceneItems = Record<string, SceneItem[]>;

export function addItem(all: SceneItems, sceneId: string, item: SceneItem): SceneItems {
  return { ...all, [sceneId]: [...(all[sceneId] ?? []), item] };
}

export function updateItem(
  all: SceneItems,
  sceneId: string,
  id: string,
  patch: Partial<SceneItem>,
): SceneItems {
  const list = all[sceneId];
  if (!list) return all;
  return {
    ...all,
    [sceneId]: list.map((it) => (it.id === id ? ({ ...it, ...patch } as SceneItem) : it)),
  };
}

export function removeItem(all: SceneItems, sceneId: string, id: string): SceneItems {
  const list = all[sceneId];
  return list ? { ...all, [sceneId]: list.filter((it) => it.id !== id) } : all;
}

/** Bring an item to the front of its scene. */
export function raiseItem(all: SceneItems, sceneId: string, id: string): SceneItems {
  const list = all[sceneId];
  const item = list?.find((it) => it.id === id);
  return list && item ? { ...all, [sceneId]: [...list.filter((it) => it.id !== id), item] } : all;
}

/** Send an item to the back of its scene. */
export function lowerItem(all: SceneItems, sceneId: string, id: string): SceneItems {
  const list = all[sceneId];
  const item = list?.find((it) => it.id === id);
  return list && item ? { ...all, [sceneId]: [item, ...list.filter((it) => it.id !== id)] } : all;
}

/**
 * Move an item to `index` in its scene's back-to-front order (the index it ends up at, clamped).
 */
export function moveItem(all: SceneItems, sceneId: string, id: string, index: number): SceneItems {
  const list = all[sceneId];
  const item = list?.find((it) => it.id === id);
  if (!list || !item) return all;
  const rest = list.filter((it) => it.id !== id);
  const at = Math.max(0, Math.min(rest.length, Math.round(index)));
  if (list.indexOf(item) === at) return all;
  return { ...all, [sceneId]: [...rest.slice(0, at), item, ...rest.slice(at)] };
}

/**
 * A copy of an item just in front of it, nudged down and right when it's placed freely (a pinned
 * one stays on its spot), so both can be seen.
 */
export function duplicateItem(
  all: SceneItems,
  sceneId: string,
  id: string,
  newId: string,
): SceneItems {
  const list = all[sceneId];
  const i = list?.findIndex((it) => it.id === id) ?? -1;
  const item = list?.[i];
  if (!list || !item) return all;
  const p = item.placement;
  const nudge = (v: number): number => Math.min(1, Math.round((v + 0.03) * 1000) / 1000);
  const copy = {
    ...item,
    id: newId,
    placement: p.anchor === null ? { ...p, x: nudge(p.x), y: nudge(p.y) } : p,
  };
  return { ...all, [sceneId]: [...list.slice(0, i + 1), copy, ...list.slice(i + 1)] };
}

/** A file left the library: it leaves every scene too. */
export function removeMedia(all: SceneItems, mediaId: string): SceneItems {
  return Object.fromEntries(
    Object.entries(all).map(([scene, list]) => [
      scene,
      list.filter((it) => it.type !== 'media' || it.mediaId !== mediaId),
    ]),
  );
}

/** A scene was deleted: its items go with it. */
export function dropScene(all: SceneItems, sceneId: string): SceneItems {
  return withoutKey(all, sceneId);
}

/** A scene with nothing in it (one shared empty list, so store selectors stay stable). */
export const NO_ITEMS: readonly SceneItem[] = [];

const CORNERS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'] as const;

/**
 * Where a new picture (media or camera) goes: the first corner no visible picture is pinned to
 * (top right first). Text has its own places.
 */
export function freeCorner(list: readonly SceneItem[]): (typeof CORNERS)[number] {
  const taken = new Set(
    list.filter((i) => i.type !== 'text' && i.visible).map((i) => i.placement.anchor),
  );
  return CORNERS.find((c) => !taken.has(c)) ?? 'top-right';
}

/** A picture in the first free corner, at a third of the width: where new media and cameras go. */
export const cornerPlacement = (inScene: readonly SceneItem[]): Placement => ({
  anchor: freeCorner(inScene),
  x: 0,
  y: 0,
  size: 0.32,
  margin: 0.025,
});

/** The whole picture. */
export const FULL_FRAME: Placement = { anchor: 'center', x: 0, y: 0, size: 1, margin: 0 };
