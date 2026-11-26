import { listCameras } from '../lib/devices';
import { usePrefsStore } from '../state/prefs';
import { useStudioStore } from '../state/studio';
import { cameraOnOpen } from './cameraItem';
import { NO_ITEMS } from './sceneItems';
import { sceneFor } from './sceneModel';

/**
 * Once, as Onda opens: put the saved camera on Live if Live shows no camera (Cameras panel ›
 * "Show it when Onda opens"). Only with camera access already given: Onda never asks at start.
 */
export async function showCameraOnOpen(): Promise<void> {
  const saved = usePrefsStore.getState().camera;
  if (!saved.onOpen) return;
  const { cameras, named } = await listCameras().catch(() => ({ cameras: [], named: false }));
  if (!named) return;
  const s = useStudioStore.getState();
  const item = cameraOnOpen(cameras, saved, s.items[sceneFor(s, 'live')] ?? NO_ITEMS);
  if (item) s.addItem('live', item);
}
