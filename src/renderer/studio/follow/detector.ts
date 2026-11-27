import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import modelAssetPath from '../assets/models/pose_landmarker_lite.task?url';
import { personFromLandmarks, type Person } from './framing';

/**
 * Finds people and their body landmarks in a camera's picture (MediaPipe's pose model, lite, on
 * the GPU; ported from Lampstand). Loaded the first time Follow me is switched on, from files
 * inside Onda; nothing leaves this computer. Runs in the studio window only: the stream window
 * just shows the framing it decides.
 */
let loading: Promise<PoseLandmarker> | null = null;

/** Up to this many people at once (the one followed is kept by PersonLock). */
const MAX_PEOPLE = 4;

function load(): Promise<PoseLandmarker> {
  loading ??= (async () => {
    const { PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const options = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath, delegate },
      runningMode: 'VIDEO' as const,
      numPoses: MAX_PEOPLE,
      // Low, as Lampstand measured: clearly seen people can score well under 0.5. Stray finds
      // are weeded out by personFromLandmarks and `distinct`.
      minPoseDetectionConfidence: 0.1,
      minPosePresenceConfidence: 0.1,
      minTrackingConfidence: 0.3,
    });
    const files = { wasmLoaderPath, wasmBinaryPath };
    // No WebGL2: the CPU instead.
    return PoseLandmarker.createFromOptions(files, options('GPU')).catch(() =>
      PoseLandmarker.createFromOptions(files, options('CPU')),
    );
  })().catch((err: unknown) => {
    loading = null; // try again next time
    throw err;
  });
  return loading;
}

/** Get the model ready (the first follow takes a moment). */
export const prepareDetector = (): Promise<unknown> => load();

let lastAt = 0;

/** The people in this frame of the video (none while it has no picture yet). */
export async function detectPeople(video: HTMLVideoElement): Promise<Person[]> {
  const d = await load();
  if (video.readyState < 2 || video.videoWidth === 0) return [];
  // The model wants timestamps that only go forward (several cameras share it).
  const at = Math.max(lastAt + 1, performance.now());
  lastAt = at;
  const result = d.detectForVideo(video, at);
  return distinct(
    result.landmarks.flatMap((l) => {
      const p = personFromLandmarks(l);
      return p ? [p] : [];
    }),
  );
}

/** The same person found twice (at low confidence it happens): keep the first. */
export function distinct(people: readonly Person[]): Person[] {
  const kept: Person[] = [];
  for (const p of people)
    if (!kept.some((k) => Math.hypot(k.eye.x - p.eye.x, k.eye.y - p.eye.y) < 0.03)) kept.push(p);
  return kept;
}
