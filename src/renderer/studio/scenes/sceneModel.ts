/**
 * Scenes and what's on air. Normally the selected scene is live. In studio mode (Edit / Live)
 * selecting a scene puts it in Edit, where it can be prepared while Live keeps showing; a
 * transition then sends Edit live. Pure functions, so every case is tested.
 */

export interface Scene {
  id: string;
  name: string;
}

export interface SceneState {
  scenes: Scene[];
  /** On air (and what the stream and recording show). */
  activeSceneId: string;
  /** Being prepared, in studio mode. */
  previewSceneId: string;
  studioMode: boolean;
}

const has = (s: SceneState, id: string): boolean => s.scenes.some((x) => x.id === id);
const first = (s: SceneState): string => s.scenes[0]?.id ?? '';

/** Choose a scene: into Edit in studio mode, straight to Live otherwise. */
/** Where something goes: Preview (in studio mode; the scene itself otherwise) or Live. */
export type StageTarget = 'edit' | 'live';

/** The scene that Preview (in studio mode) or Live works on. */
export const sceneFor = (
  s: Pick<SceneState, 'studioMode' | 'previewSceneId' | 'activeSceneId'>,
  to: StageTarget,
): string => (to === 'edit' && s.studioMode ? s.previewSceneId : s.activeSceneId);

export function selectScene(s: SceneState, id: string): SceneState {
  if (!has(s, id)) return s;
  return s.studioMode ? { ...s, previewSceneId: id } : { ...s, activeSceneId: id };
}

/** As many scenes as a studio keeps (the saved studio's limit). */
export const MAX_SCENES = 50;

/** A new scene is selected at once (so in studio mode it opens in Preview, not on air). */
export function addScene(s: SceneState, scene: Scene): SceneState {
  if (s.scenes.length >= MAX_SCENES) return s;
  return selectScene({ ...s, scenes: [...s.scenes, scene] }, scene.id);
}

/** Delete a scene (never the last one); Edit and Live move to the first scene if it was theirs. */
export function removeScene(s: SceneState, id: string): SceneState {
  if (s.scenes.length <= 1 || !has(s, id)) return s;
  const next = { ...s, scenes: s.scenes.filter((x) => x.id !== id) };
  return {
    ...next,
    activeSceneId: s.activeSceneId === id ? first(next) : s.activeSceneId,
    previewSceneId: s.previewSceneId === id ? first(next) : s.previewSceneId,
  };
}

/** Entering studio mode starts Edit from what's live; leaving keeps Live as it is. */
export function setStudioMode(s: SceneState, on: boolean): SceneState {
  return on
    ? { ...s, studioMode: true, previewSceneId: s.activeSceneId }
    : { ...s, studioMode: false };
}

/**
 * Send Edit live. Edit keeps its scene, ready to change for the next moment. Sending the scene
 * that's already live sends its changes (the store refreshes Live's copy, scenes/liveView.ts).
 */
export function takeLive(s: SceneState): SceneState {
  if (!s.studioMode || !has(s, s.previewSceneId)) return s;
  return s.activeSceneId === s.previewSceneId ? s : { ...s, activeSceneId: s.previewSceneId };
}

/** Point Live and Edit at scenes that exist (after loading a saved studio). */
export function normalizeScenes(s: SceneState): SceneState {
  return {
    ...s,
    activeSceneId: has(s, s.activeSceneId) ? s.activeSceneId : first(s),
    previewSceneId: has(s, s.previewSceneId)
      ? s.previewSceneId
      : has(s, s.activeSceneId)
        ? s.activeSceneId
        : first(s),
  };
}
