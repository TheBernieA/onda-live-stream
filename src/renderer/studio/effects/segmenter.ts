import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import modelAssetPath from '../assets/models/selfie_segmenter_landscape.tflite?url';
import type { Mask } from './renderer';

/**
 * Finds the person in a camera frame (MediaPipe's selfie segmenter, on the GPU). Loaded the
 * first time blur or remove is used, from files inside Onda; nothing leaves this computer.
 */
let loading: Promise<ImageSegmenter> | null = null;

export type SegmenterStatus = 'idle' | 'loading' | 'ready' | 'failed';
let status: SegmenterStatus = 'idle';
const listeners = new Set<() => void>();
const setStatus = (s: SegmenterStatus): void => {
  status = s;
  for (const fn of listeners) fn();
};

/** How loading the model is going (for useSyncExternalStore). */
export const segmenterStatus = {
  get: (): SegmenterStatus => status,
  subscribe: (fn: () => void): (() => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export function loadSegmenter(): Promise<ImageSegmenter> {
  if (loading) return loading;
  setStatus('loading');
  loading = (async () => {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
    return ImageSegmenter.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetPath, delegate: 'GPU' },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      },
    );
  })().then(
    (s) => {
      setStatus('ready');
      return s;
    },
    (err: unknown) => {
      loading = null; // try again next time
      setStatus('failed');
      throw err;
    },
  );
  return loading;
}

/**
 * Turns each frame's confidence mask into a texture's bytes, blended with the previous frame's
 * so the edge doesn't flicker. One per camera (the blend is per camera).
 */
export class MaskSmoother {
  private bytes: Uint8Array | null = null;

  /** `keep` is how much of the previous frame's mask stays (0 = none). */
  update(values: Float32Array, width: number, height: number, keep = 0.4): Mask {
    const n = width * height;
    if (this.bytes?.length !== n) this.bytes = null;
    const out = this.bytes ?? new Uint8Array(n);
    const prev = this.bytes !== null;
    for (let i = 0; i < n; i++) {
      const v = Math.min(255, Math.max(0, (values[i] ?? 0) * 255));
      out[i] = prev ? Math.round((out[i] ?? 0) * keep + v * (1 - keep)) : Math.round(v);
    }
    this.bytes = out;
    return { data: out, width, height };
  }
}
