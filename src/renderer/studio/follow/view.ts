import { WHOLE, type CameraView } from './framing';

/**
 * How a camera's follow view is shown: a CSS transform on the picture inside its box (the box
 * clips it). The GPU does it as it composites, so it costs the stream window nothing: no extra
 * decoding, drawing or copying.
 *
 * Moving the picture by (0.5 − x, 0.5 − y) of its size puts the view's middle in the box's middle,
 * then scaling about the middle by `zoom` fills the box with the view. A mirrored camera is shown
 * flipped, so the view's x is flipped to match.
 */
export function viewTransform(view: CameraView | undefined, mirror: boolean): string | undefined {
  if (!view || isWhole(view)) return undefined;
  const x = mirror ? 1 - view.x : view.x;
  const pct = (v: number): string => `${round((0.5 - v) * 100)}%`;
  return `scale(${round(view.zoom)}) translate(${pct(x)}, ${pct(view.y)})`;
}

/** The whole picture (or so close it shows no difference). */
export const isWhole = (v: CameraView): boolean =>
  v.zoom <= 1.001 && Math.abs(v.x - WHOLE.x) < 0.001 && Math.abs(v.y - WHOLE.y) < 0.001;

/** Two views close enough that sending the second changes nothing anyone could see. */
export function sameView(a: CameraView | undefined, b: CameraView | undefined): boolean {
  if (!a || !b) return a === b;
  return (
    Math.abs(a.x - b.x) < 0.0005 &&
    Math.abs(a.y - b.y) < 0.0005 &&
    Math.abs(a.zoom - b.zoom) < 0.001
  );
}

const round = (v: number): number => Math.round(v * 1000) / 1000;
