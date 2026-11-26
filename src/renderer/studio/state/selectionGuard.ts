import type { SceneItems } from '../scenes/sceneItems';
import { useStudioStore } from './studio';
import { useUiStore, type Selection } from './ui';

/**
 * Whether a selected item is still where it was picked: its stage still shows its scene and the
 * item is still in it. A hidden item can stay selected (to edit it, or turn it back on from the
 * lists); only visible items get a toolbar on the picture. Pure, for the guard below.
 */
export function stillShown(
  sel: Selection,
  s: { studioMode: boolean; previewSceneId: string; activeSceneId: string; items: SceneItems },
): boolean {
  const stageScene =
    sel.stage === 'edit'
      ? s.studioMode
        ? s.previewSceneId
        : null
      : sel.stage === 'single'
        ? s.studioMode
          ? null
          : s.activeSceneId
        : null; // Live isn't editable: nothing stays selected there
  if (stageScene !== sel.sceneId) return false;
  return s.items[sel.sceneId]?.some((i) => i.id === sel.itemId) ?? false;
}

/**
 * Lets go of a selection that's no longer on screen (scene switched, item turned off or removed,
 * studio mode changed), so the Text panel, the toolbar and Delete never act on something unseen.
 * Returns the stop.
 */
export function guardSelection(): () => void {
  const check = (): void => {
    const sel = useUiStore.getState().selected;
    if (sel && !stillShown(sel, useStudioStore.getState())) useUiStore.getState().select(null);
  };
  const stopStudio = useStudioStore.subscribe(check);
  const stopUi = useUiStore.subscribe(check);
  return () => {
    stopStudio();
    stopUi();
  };
}
