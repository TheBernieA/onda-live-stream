import { useEffect, useRef } from 'react';
import { inStreamWindow, streamMix } from '../lib/streamMix';
import { studioMix } from '../lib/studioMix';
import type { VisualizerSceneItem } from '../scenes/sceneItems';
import { bandLevels, smoothLevels, wavePoints, type VisStyle } from './visualizer';

/** The visualizer's look (what VisualizerView draws). */
export type VisualizerLook = Pick<
  VisualizerSceneItem,
  'source' | 'style' | 'color' | 'bars' | 'sensitivity'
>;

/**
 * What a visualizer reads: the stream window's own mix there (what viewers hear), the studio's
 * elsewhere (its mixer's sound, there while the mixer makes it). Looked up again now and then,
 * since a channel's strip is rebuilt when its device changes.
 */
function analyserFor(source: string): AnalyserNode | null {
  return inStreamWindow ? (streamMix()?.analyser(source) ?? null) : studioMix().analyser(source);
}

/** How often to look the analyser up again (ms). */
const RELOOK_MS = 1000;

/** Bars that follow the sound, drawn on a canvas each frame (WebAudio's analyser, no copies). */
export function VisualizerView({ item }: { item: VisualizerLook }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // The loop reads the latest settings without restarting.
  const look = useRef(item);
  useEffect(() => {
    look.current = item;
  });

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let raf = 0;
    let analyser: AnalyserNode | null = null;
    let lookedAt = -Infinity;
    let source = '';
    let freq = new Uint8Array(0);
    let time = new Uint8Array(0);
    let levels: number[] = [];

    const size = (): void => {
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(el.clientWidth * dpr));
      const h = Math.max(1, Math.round(el.clientHeight * dpr));
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
    };
    const resized = new ResizeObserver(size);
    resized.observe(el);
    size();

    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      const v = look.current;
      if (v.source !== source || now - lookedAt > RELOOK_MS) {
        source = v.source;
        lookedAt = now;
        analyser = analyserFor(source);
        if (analyser && freq.length !== analyser.frequencyBinCount) {
          freq = new Uint8Array(analyser.frequencyBinCount);
          time = new Uint8Array(analyser.fftSize);
        }
      }
      const count = v.style === 'wave' ? 96 : v.bars;
      let next: number[];
      if (v.style === 'wave') {
        if (analyser) analyser.getByteTimeDomainData(time);
        else time.fill(128);
        next = analyser ? wavePoints(time, count, v.sensitivity) : new Array<number>(count).fill(0);
        levels =
          next.length === levels.length ? next.map((p, i) => ((levels[i] ?? 0) + p) / 2) : next;
      } else {
        if (analyser) analyser.getByteFrequencyData(freq);
        next = analyser
          ? bandLevels(freq, analyser.context.sampleRate, count, v.sensitivity)
          : new Array<number>(count).fill(0);
        levels = smoothLevels(levels, next);
      }
      draw(ctx, el.width, el.height, v.style, levels, v.color || '#ffffff');
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      resized.disconnect();
    };
  }, []);

  return <canvas ref={canvas} className="pointer-events-none block size-full" />;
}

function draw(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: VisStyle,
  levels: readonly number[],
  color: string,
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  const n = levels.length;
  if (n === 0) return;

  if (style === 'wave') {
    const mid = h / 2;
    ctx.lineWidth = Math.max(2, h * 0.035);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const pad = ctx.lineWidth;
    ctx.beginPath();
    levels.forEach((p, i) => {
      const x = pad + ((w - 2 * pad) * i) / Math.max(1, n - 1);
      const y = mid - p * (mid - pad);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    return;
  }

  if (style === 'circle') {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.3;
    const reach = Math.min(w, h) * 0.18;
    const thick = Math.max(2, ((2 * Math.PI * r) / n) * 0.55);
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    ctx.beginPath();
    levels.forEach((v, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const len = Math.max(thick * 0.6, v * reach);
      ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(a) * (r + len), cy + Math.sin(a) * (r + len));
    });
    ctx.stroke();
    return;
  }

  const slot = w / n;
  const bar = Math.max(1, slot * 0.62);
  const radius = Math.min(bar / 2, 6);
  const min = Math.max(2, h * 0.03);
  levels.forEach((v, i) => {
    const x = i * slot + (slot - bar) / 2;
    if (style === 'mirror') {
      const bh = Math.max(min, v * h);
      roundRect(ctx, x, (h - bh) / 2, bar, bh, radius);
    } else {
      const bh = Math.max(min, v * h);
      roundRect(ctx, x, h - bh, bar, bh, radius);
    }
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2));
  ctx.fill();
}
