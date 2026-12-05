import { stageContent, type LiveView } from '../scenes/liveView';
import type { MediaSceneItem, SceneItem, SceneItems } from '../scenes/sceneItems';
import type { SceneBackgrounds } from '../backgrounds/sceneBackground';
import type { PlaybackGroup } from '../state/playback';

/** The videos and sounds a picture plays (pictures and hidden items have nothing to control). */
export const videosOf = (items: readonly SceneItem[] | undefined): MediaSceneItem[] =>
  (items ?? []).filter(
    (i): i is MediaSceneItem => i.type === 'media' && i.kind !== 'image' && i.visible,
  );

interface Scenes {
  studioMode: boolean;
  activeSceneId: string;
  previewSceneId: string;
  live: LiveView | null;
  items: SceneItems;
  backgrounds: SceneBackgrounds;
}

/**
 * The videos and sounds on each group's picture: 'out' is Live (its copy, in studio mode) or the only
 * picture; 'edit' is Preview, there only in studio mode.
 */
export function groupVideos(s: Scenes, group: PlaybackGroup): MediaSceneItem[] {
  if (group === 'edit') return s.studioMode ? videosOf(s.items[s.previewSceneId]) : [];
  return videosOf(stageContent(s, s.activeSceneId, s.studioMode).items);
}
