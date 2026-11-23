import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import { RefPool, realSchedule } from '../lib/refPool';
import { needsSegmentation, type CameraEffect } from './effect';
import { EffectRenderer, type Mask } from './renderer';
import { loadSegmenter, MaskSmoother } from './segmenter';

/**
 * One camera's effect, worked out once per camera frame and shared by every view of it (Edit,
 * Live, later the compositor): each view copies `canvas` when told a frame is ready.
 */
export class EffectProcessor {
  private readonly renderer = new EffectRenderer();
  private readonly video = document.createElement('video');
  private readonly smoother = new MaskSmoother();
  private readonly listeners = new Set<() => void>();
  private segmenter: ImageSegmenter | null = null;
  private effect: CameraEffect;
  private running = true;
  /** The segmentation model couldn't start here (blur and remove then show the plain camera). */
  segmentationFailed = false;

  constructor(stream: MediaStream, effect: CameraEffect) {
    this.effect = effect;
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.srcObject = stream;
    void this.video.play().catch(() => undefined);
    this.prepare();
    this.next();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.canvas;
  }

  setEffect(effect: CameraEffect): void {
    this.effect = effect;
    this.prepare();
  }

  /** Called after every processed frame. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  dispose(): void {
    this.running = false;
    this.listeners.clear();
    this.video.srcObject = null;
    this.renderer.dispose();
  }

  private prepare(): void {
    if (!needsSegmentation(this.effect.mode) || this.segmenter || this.segmentationFailed) return;
    loadSegmenter().then(
      (s) => (this.segmenter = s),
      () => {
        this.segmentationFailed = true;
        for (const fn of this.listeners) fn();
      },
    );
  }

  /** Work only when the camera has a new frame (no busy loop). */
  private next(): void {
    if (!this.running) return;
    this.video.requestVideoFrameCallback(() => {
      this.frame();
      this.next();
    });
  }

  private frame(): void {
    let mask: Mask | null = null;
    if (needsSegmentation(this.effect.mode) && this.segmenter) {
      try {
        this.segmenter.segmentForVideo(this.video, performance.now(), (result) => {
          const m = result.confidenceMasks?.[0];
          if (m) mask = this.smoother.update(m.getAsFloat32Array(), m.width, m.height);
          result.close();
        });
      } catch {
        mask = null;
      }
    }
    this.renderer.draw(this.video, this.effect, mask);
    for (const fn of this.listeners) fn();
  }
}

/** Processors linger briefly after the last view, like cameras. */
const processors = new RefPool<EffectProcessor>((p) => p.dispose(), realSchedule, 1500);

/**
 * The processor for a camera item showing this stream with this effect, for as long as the
 * component shows it. Effect changes (sliders) update it in place; a new processor only for a
 * new item or stream, or when the effect is turned on.
 */
export function useEffectProcessor(
  itemId: string,
  stream: MediaStream | null,
  effect: CameraEffect,
): EffectProcessor | null {
  const key = stream && effect.mode !== 'none' ? `${itemId}|${stream.id}` : null;
  // The effect a new processor starts with (kept current by the first effect, which runs first).
  const latest = useRef(effect);
  useEffect(() => {
    latest.current = effect;
  });
  useEffect(() => {
    if (!key || !stream) return;
    return processors.acquire(key, () => new EffectProcessor(stream, latest.current)).release;
  }, [key, stream]);
  const processor = useSyncExternalStore(processors.subscribe, () =>
    key ? (processors.peek(key) ?? null) : null,
  );
  useEffect(() => {
    processor?.setEffect(effect);
  }, [processor, effect]);
  return processor;
}
