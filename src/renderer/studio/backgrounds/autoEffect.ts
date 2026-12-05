import type { EffectMode } from '../effects/effect';
import type { SceneBackground } from './sceneBackground';

/** A camera in the scene, as far as the rule below needs it. */
export interface CameraMode {
  id: string;
  mode: EffectMode;
}

/**
 * What picking a scene background does to the scene's cameras, so one click gives the obvious
 * result:
 * - a background while no camera has an effect: remove behind every camera (a full-frame camera
 *   would otherwise cover the new background, and nothing would seem to happen);
 * - none: a removed background goes back to the plain camera (removed with nothing behind it,
 *   the person floats on black).
 * Blur and green screen are deliberate choices and are never touched. Returns only the cameras
 * that change, with their new mode.
 */
export function autoEffects(
  next: SceneBackground,
  cameras: readonly CameraMode[],
): Record<string, EffectMode> {
  if (next.kind === 'none') {
    return Object.fromEntries(
      cameras.filter((c) => c.mode === 'remove').map((c) => [c.id, 'none' as const]),
    );
  }
  if (cameras.some((c) => c.mode !== 'none')) return {};
  return Object.fromEntries(cameras.map((c) => [c.id, 'remove' as const]));
}
