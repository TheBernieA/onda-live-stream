import type { SceneBackground, SceneBackgrounds } from '../backgrounds/sceneBackground';
import type { SceneItem, SceneItems } from './sceneItems';

/**
 * What Live shows in studio mode: a copy of a scene taken when it was sent live. Edit changes
 * the scene itself; Live keeps showing this copy until the next send, even when Edit and Live
 * are the same scene. Outside studio mode there's no copy and Live shows the scene as it is.
 */
export interface LiveView {
  sceneId: string;
  items: SceneItem[];
  background: SceneBackground | null;
  /** Counts sends, so sending the same scene again still plays the transition. */
  take: number;
}

export function captureLive(
  sceneId: string,
  items: SceneItems,
  backgrounds: SceneBackgrounds,
  take: number,
): LiveView {
  return { sceneId, items: items[sceneId] ?? [], background: backgrounds[sceneId] ?? null, take };
}

/** What a stage shows: Live's copy on the Live stage when there is one, else the scene itself. */
export function stageContent(
  s: { live: LiveView | null; items: SceneItems; backgrounds: SceneBackgrounds },
  sceneId: string,
  live: boolean,
): { items: SceneItem[] | undefined; background: SceneBackground | undefined } {
  if (live && s.live?.sceneId === sceneId) {
    return { items: s.live.items, background: s.live.background ?? undefined };
  }
  return { items: s.items[sceneId], background: s.backgrounds[sceneId] };
}

/** Edit holds changes Live doesn't show yet. */
export function hasUnsentChanges(
  live: LiveView | null,
  editSceneId: string,
  items: SceneItems,
  backgrounds: SceneBackgrounds,
): boolean {
  if (!live) return false;
  if (live.sceneId !== editSceneId) return true;
  return (
    JSON.stringify(live.items) !== JSON.stringify(items[editSceneId] ?? []) ||
    JSON.stringify(live.background) !== JSON.stringify(backgrounds[editSceneId] ?? null)
  );
}

/** Something was added straight to Live ("Go live" from a panel): it shows at once. */
export function addToLive(
  live: LiveView | null,
  sceneId: string,
  item: SceneItem,
): LiveView | null {
  return live?.sceneId === sceneId ? { ...live, items: [...live.items, item] } : live;
}

/**
 * One item as it is in Edit, put on Live now (Sources › Put on Live): replaced where it is, or
 * added in front when Live doesn't have it yet. Only when Live shows that scene.
 */
export function putOnLive(
  live: LiveView | null,
  sceneId: string,
  item: SceneItem,
): LiveView | null {
  if (live?.sceneId !== sceneId) return live;
  const has = live.items.some((it) => it.id === item.id);
  return {
    ...live,
    items: has ? live.items.map((it) => (it.id === item.id ? item : it)) : [...live.items, item],
  };
}

/** Changes that aren't to the picture: Live takes them at once, so they never count as unsent. */
const FACTS = new Set(['aspect', 'locked', 'label', 'loop']);

/**
 * A change Live must follow at once: what the camera or file turned out to be (its shape), how
 * it's kept in lists (lock, name), or how it plays (repeat, from the media bar), not an edit.
 * Edits (place, size, text…) wait for the next send.
 */
export function followFact(
  live: LiveView | null,
  sceneId: string,
  id: string,
  patch: Partial<SceneItem>,
): LiveView | null {
  const keys = Object.keys(patch);
  if (!live || live.sceneId !== sceneId || keys.length === 0 || !keys.every((k) => FACTS.has(k)))
    return live;
  return {
    ...live,
    items: live.items.map((it) => (it.id === id ? ({ ...it, ...patch } as SceneItem) : it)),
  };
}

/** A file left the library: Live stops showing it too (it can't play any more). */
export function liveWithoutMedia(live: LiveView | null, mediaId: string): LiveView | null {
  if (!live) return live;
  return {
    ...live,
    items: live.items.filter((i) => i.type !== 'media' || i.mediaId !== mediaId),
    background:
      live.background?.kind === 'media' && live.background.mediaId === mediaId
        ? null
        : live.background,
  };
}

type AheadInputs = {
  studioMode: boolean;
  live: LiveView | null;
  previewSceneId: string;
  items: SceneItems;
  backgrounds: SceneBackgrounds;
};
let lastAhead: { inputs: unknown[]; result: boolean } | null = null;

/**
 * The store's view: Preview (in studio mode) holds changes Live doesn't show yet. Remembered
 * until one of its inputs changes, so typing a title (any other store change) costs nothing.
 */
export const editIsAhead = (s: AheadInputs): boolean => {
  const inputs = [s.studioMode, s.live, s.previewSceneId, s.items, s.backgrounds];
  if (lastAhead?.inputs.every((v, i) => v === inputs[i])) return lastAhead.result;
  const result = s.studioMode && hasUnsentChanges(s.live, s.previewSceneId, s.items, s.backgrounds);
  lastAhead = { inputs, result };
  return result;
};

interface LiveState {
  studioMode: boolean;
  activeSceneId: string;
  live: LiveView | null;
  items: SceneItems;
}

/** The item as Live shows it (studio mode: Live's copy; else the scene itself), if it does. */
function onLive(s: LiveState, sceneId: string, id: string): SceneItem | undefined {
  if (s.studioMode)
    return s.live?.sceneId === sceneId ? s.live.items.find((it) => it.id === id) : undefined;
  return s.activeSceneId === sceneId ? s.items[sceneId]?.find((it) => it.id === id) : undefined;
}

/** Whether viewers see this item now (the red tally in lists). */
export const isOnAir = (s: LiveState, sceneId: string, id: string): boolean =>
  onLive(s, sceneId, id)?.visible === true;

/**
 * What "put on Live" would do for one item: add it (Live shows its scene without it), update it
 * (Live's copy differs from Edit), or nothing to do (null).
 */
export function livePut(s: LiveState, sceneId: string, id: string): 'add' | 'update' | null {
  if (!s.studioMode || s.live?.sceneId !== sceneId) return null;
  const edit = s.items[sceneId]?.find((it) => it.id === id);
  if (!edit) return null;
  const shown = onLive(s, sceneId, id);
  if (!shown) return 'add';
  return JSON.stringify(shown) === JSON.stringify(edit) ? null : 'update';
}
