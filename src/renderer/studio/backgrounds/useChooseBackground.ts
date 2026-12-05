import { useCallback } from 'react';
import type { EffectMode } from '../effects/effect';
import { NO_ITEMS, type CameraSceneItem } from '../scenes/sceneItems';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { autoEffects } from './autoEffect';
import type { SceneBackground } from './sceneBackground';

/**
 * Set a scene's background the way the Background panel and Media both do: the picture, plus
 * `autoEffects` on the scene's cameras (Remove when none has an effect, off again for none), with
 * Undo for the cameras. `announce` also says where it went when nothing else would (Media, where
 * the background panel isn't in view).
 */
export function useChooseBackground(): (
  sceneId: string,
  bg: SceneBackground,
  announce?: boolean,
) => void {
  const setBackground = useStudioStore((s) => s.setBackground);
  const updateItem = useStudioStore((s) => s.updateItem);
  const notify = useUiStore((s) => s.notify);

  return useCallback(
    (sceneId, bg, announce = false) => {
      const cameras = (useStudioStore.getState().items[sceneId] ?? NO_ITEMS).filter(
        (i): i is CameraSceneItem => i.type === 'camera',
      );
      const setModes = (modes: Record<string, EffectMode>): void => {
        const items = useStudioStore.getState().items[sceneId] ?? NO_ITEMS;
        for (const [id, mode] of Object.entries(modes)) {
          const cam = items.find((i): i is CameraSceneItem => i.id === id && i.type === 'camera');
          if (cam) updateItem(sceneId, id, { effect: { ...cam.effect, mode } });
        }
      };
      const changes = autoEffects(
        bg,
        cameras.map((c) => ({ id: c.id, mode: c.effect.mode })),
      );
      const before = Object.fromEntries(
        cameras.filter((c) => c.id in changes).map((c) => [c.id, c.effect.mode]),
      );
      setBackground([sceneId], bg);
      setModes(changes);

      const removed = bg.kind !== 'none' && Object.keys(changes).length > 0;
      if (!removed && !announce) return;
      notify({
        tone: 'info',
        title: removed
          ? 'Background removed behind you'
          : bg.kind === 'none'
            ? 'Background cleared'
            : 'Background set',
        body: removed && !announce ? 'You’re now in front of the picture.' : whereItShows(sceneId),
        ...(removed && { action: { label: 'Undo', run: () => setModes(before) } }),
      });
    },
    [setBackground, updateItem, notify],
  );
}

/** "On Main, in Preview until you send it live." (studio mode) or "On Main." */
function whereItShows(sceneId: string): string {
  const s = useStudioStore.getState();
  const name = s.scenes.find((x) => x.id === sceneId)?.name ?? 'this scene';
  return s.studioMode ? `On ${name}, in Preview until you send it live.` : `On ${name}.`;
}
