import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import { LINGER_MS, RefPool, realSchedule } from '../lib/refPool';
import { frameStride } from './frameStride';
import { needsSegmentation, type CameraEffect } from './effect';
import { EffectRenderer, type Mask } from './renderer';
import { loadSegmenter, MaskSmoother } from './segmenter';

/** Plays a camera stream in a hidden video and calls `onFrame` for each new camera frame. */
class FrameSource {
  readonly video = document.createElement('video');
  private running = true;

  constructor(stream: MediaStream, onFrame: () => void) {
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.srcObject = stream;
    void this.video.play().catch(() => undefined);
    let n = 0;
    const next = (): void => {
      if (!this.running) return;
      // Work only when the camera has a new frame (no busy loop).
      this.video.requestVideoFrameCallback(() => {
        // Every frame, or every other one while the studio eases off (effects/frameStride.ts).
        if (n++ % frameStride() === 0) onFrame();
        next();
      });
    };
    next();
  }

  dispose(): void {
    this.running = false;
    this.video.srcObject = null;
  }
}

/**
 * Where the person is in a camera's picture, worked out once per camera frame however many
 * processors (Preview, Live) use it: finding the person is the expensive part.
 */
class MaskSource {
  private readonly frames: FrameSource;
  private readonly smoother = new MaskSmoother();
  private segmenter: ImageSegmenter | null = null;
  latest: Mask | null = null;

  constructor(stream: MediaStream) {
    this.frames = new FrameSource(stream, () => this.segment());
    // If the model can't start, there's never a mask: blur and remove show the plain camera.
    loadSegmenter().then(
      (s) => (this.segmenter = s),
      () => undefined,
    );
  }

  private segment(): void {
    if (!this.segmenter) return;
    try {
      this.segmenter.segmentForVideo(this.frames.video, performance.now(), (result) => {
        const m = result.confidenceMasks?.[0];
        if (m) this.latest = this.smoother.update(m.getAsFloat32Array(), m.width, m.height);
        result.close();
      });
    } catch {
      // A frame the model couldn't take: keep the last mask.
    }
  }

  dispose(): void {
    this.frames.dispose();
  }
}

/** One mask source per camera stream, shared; it lingers briefly like cameras do. */
const masks = new RefPool<MaskSource>((m) => m.dispose(), realSchedule, LINGER_MS);

/**
 * A camera with its effect, drawn once per camera frame for one stage and shared by that stage's
 * views. Preview and Live each have their own (their effects can differ until the next send);
 * the person-finding behind blur and remove is shared between them (MaskSource).
 */
export class EffectProcessor {
  private readonly renderer: EffectRenderer;
  private readonly frames: FrameSource;
  private readonly listeners = new Set<() => void>();
  private mask: { source: MaskSource; release: () => void } | null = null;
  private effect: CameraEffect;

  /** Throws when the GPU can't draw effects (no WebGL2): the caller shows the plain camera. */
  constructor(
    private readonly stream: MediaStream,
    effect: CameraEffect,
    /** The GPU context was lost: the caller shows the plain camera from now on. */
    onLost: () => void,
  ) {
    this.renderer = new EffectRenderer();
    this.renderer.onLost = onLost;
    this.effect = effect;
    this.frames = new FrameSource(stream, () => this.frame());
    this.useMask();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.canvas;
  }

  setEffect(effect: CameraEffect): void {
    this.effect = effect;
    this.useMask();
  }

  /** Called after every processed frame. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  dispose(): void {
    this.halt();
    this.renderer.dispose();
  }

  /**
   * Stop the per-frame work (the camera's frames, its segmentation): the GPU context was lost and
   * the stage shows the plain camera now. It ran on every camera frame until the item left the
   * picture otherwise, for nothing.
   */
  halt(): void {
    this.listeners.clear();
    this.frames.dispose();
    this.mask?.release();
    this.mask = null;
  }

  /** Take the camera's mask source while the effect needs one; let it go when it doesn't. */
  private useMask(): void {
    const needs = needsSegmentation(this.effect.mode);
    if (needs && !this.mask) {
      const stream = this.stream;
      const lease = masks.acquire(stream.id, () => new MaskSource(stream));
      this.mask = { source: lease.value, release: lease.release };
    } else if (!needs && this.mask) {
      this.mask.release();
      this.mask = null;
    }
  }

  private frame(): void {
    this.renderer.draw(this.frames.video, this.effect, this.mask?.source.latest ?? null);
    for (const fn of this.listeners) fn();
  }
}

/** Processors linger briefly after the last view, like cameras. */
const processors = new RefPool<EffectProcessor>((p) => p.dispose(), realSchedule, LINGER_MS);
/** Keys whose processor couldn't start (no WebGL2): they show the plain camera. */
const failed = new Set<string>();

/**
 * The processor for a camera item on one stage (`scope`: 'edit', 'live', 'single'), for as long
 * as the component shows it; null when the effect is off or the GPU can't draw it (the plain
 * camera shows instead). Effect changes (sliders) update it in place.
 */
export function useEffectProcessor(
  scope: string,
  itemId: string,
  stream: MediaStream | null,
  effect: CameraEffect,
): EffectProcessor | null {
  const key = stream && effect.mode !== 'none' ? `${scope}|${itemId}|${stream.id}` : null;
  // The effect a new processor starts with (kept current by the first effect, which runs first).
  const latest = useRef(effect);
  useEffect(() => {
    latest.current = effect;
  });
  useEffect(() => {
    if (!key || !stream || failed.has(key)) return;
    try {
      const lease = processors.acquire(
        key,
        () =>
          new EffectProcessor(stream, latest.current, () => {
            failed.add(key);
            processors.evict(key, lease.value);
            lease.value.halt();
          }),
      );
      return lease.release;
    } catch {
      failed.add(key);
      return undefined;
    }
  }, [key, stream]);
  const processor = useSyncExternalStore(processors.subscribe, () =>
    key ? (processors.peek(key) ?? null) : null,
  );
  useEffect(() => {
    processor?.setEffect(effect);
  }, [processor, effect]);
  return processor;
}
