import type { CameraQuality } from '../lib/cameraPool';
import type { LiveView } from '../scenes/liveView';
import type { SceneItems } from '../scenes/sceneItems';
import type { ShotSize } from './framing';

/** A camera Follow me is on for: which, at what quality the stages open it, and how close. */
export interface FollowTarget {
  deviceId: string;
  quality: CameraQuality;
  size: ShotSize;
}

/**
 * The cameras to follow now: camera items with Follow me on and shown, in the Edit scene or on
 * Live (studio mode: Live's copy; else the scene on air). One per camera: every stage showing
 * it shows the same framing. Pure, so it's tested.
 */
export function followTargets(s: {
  studioMode: boolean;
  previewSceneId: string;
  activeSceneId: string;
  items: SceneItems;
  live: LiveView | null;
}): FollowTarget[] {
  const edit = s.items[s.studioMode ? s.previewSceneId : s.activeSceneId] ?? [];
  const live = s.studioMode ? (s.live?.items ?? []) : [];
  const out = new Map<string, FollowTarget>();
  for (const it of [...edit, ...live]) {
    if (it.type !== 'camera' || !it.visible || !it.follow?.on || out.has(it.deviceId)) continue;
    out.set(it.deviceId, { deviceId: it.deviceId, quality: it.quality, size: it.follow.size });
  }
  return [...out.values()];
}

/**
 * How far a camera's picture may be zoomed before it turns soft, by the quality it's opened at
 * (a 720p webcam at 2× shows 640×360 of it, about as far as a stream can take).
 */
export const MAX_ZOOM: Record<CameraQuality, number> = { '720p': 2, '1080p': 2.5, '4k': 4 };
