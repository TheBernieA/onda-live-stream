import { DEFAULT_EFFECT } from '../effects/effect';
import type { CameraQuality } from '../lib/cameraPool';
import { cornerPlacement, FULL_FRAME, type CameraSceneItem, type SceneItem } from './sceneItems';

export interface CameraChoice {
  deviceId: string;
  name: string;
  quality: CameraQuality;
  mirror: boolean;
  /** Height / width, if known (the item corrects it once the picture arrives). */
  aspect?: number;
}

/** A camera item: the first picture in a scene fills it, later ones go to a free corner. */
export function cameraItem(inScene: readonly SceneItem[], c: CameraChoice): CameraSceneItem {
  const first = !inScene.some((i) => i.type !== 'text');
  return {
    id: crypto.randomUUID(),
    type: 'camera',
    deviceId: c.deviceId,
    name: c.name || 'Camera',
    quality: c.quality,
    mirror: c.mirror,
    aspect: c.aspect ?? 9 / 16,
    effect: DEFAULT_EFFECT,
    visible: true,
    placement: first ? FULL_FRAME : cornerPlacement(inScene),
  };
}

/**
 * Which camera to show when Onda opens: the one saved in the Cameras panel (or the first, if it
 * isn't plugged in), unless the scene already shows a camera. Null: nothing to add.
 */
export function cameraOnOpen(
  cameras: readonly { deviceId: string; label: string }[],
  saved: { deviceId: string; quality: CameraQuality; mirror: boolean },
  inScene: readonly SceneItem[],
): CameraSceneItem | null {
  if (inScene.some((i) => i.type === 'camera')) return null;
  const cam = cameras.find((c) => c.deviceId === saved.deviceId) ?? cameras[0];
  if (!cam) return null;
  return cameraItem(inScene, {
    deviceId: cam.deviceId,
    name: cam.label,
    quality: saved.quality,
    mirror: saved.mirror,
  });
}
