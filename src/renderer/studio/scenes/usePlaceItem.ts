import { useCallback } from 'react';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import type { SceneItem } from './sceneItems';
import { sceneFor } from './sceneModel';

export type PlaceTarget = 'edit' | 'live';

/**
 * Put a new item in the Edit scene (studio mode) or the Live one, and select it on that stage.
 * `make` gets what the scene already holds, to pick a free spot.
 */
export function usePlaceItem(): (
  to: PlaceTarget,
  make: (inScene: readonly SceneItem[]) => SceneItem,
) => void {
  const addItem = useStudioStore((s) => s.addItem);
  const select = useUiStore((s) => s.select);
  return useCallback(
    (to, make) => {
      const s = useStudioStore.getState();
      const item = make(s.items[sceneFor(s, to)] ?? []);
      const sceneId = addItem(to, item);
      select({ sceneId, itemId: item.id, stage: s.studioMode ? to : 'single' });
    },
    [addItem, select],
  );
}
