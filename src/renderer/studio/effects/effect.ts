import { z } from 'zod';

/**
 * A camera's background effect. One shape for every mode, so switching mode keeps each mode's
 * tuning (the creator's green-screen settings survive trying blur).
 *
 * - none: the camera as it is.
 * - blur: the background blurred, the person sharp (no green screen needed).
 * - remove: only the person; the scene's background shows behind them (no green screen needed).
 * - chroma: a real green (or blue) screen keyed out; the scene's background shows behind.
 */
export const EFFECT_MODES = ['none', 'blur', 'remove', 'chroma'] as const;
export type EffectMode = (typeof EFFECT_MODES)[number];

const unit = z.number().min(0).max(1);
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

export const CameraEffectSchema = z.object({
  mode: z.enum(EFFECT_MODES),
  /** Blur strength (blur). */
  blur: unit,
  /** Edge softness around the person (blur, remove). */
  edge: unit,
  /** The screen's colour (chroma). */
  key: hex,
  /** How far from the key colour still counts as screen (chroma). */
  similarity: unit,
  /** How gradually the edge goes from screen to subject (chroma). */
  smoothness: unit,
  /** How much of the screen's colour cast is taken off the subject (chroma). */
  spill: unit,
});
export type CameraEffect = z.infer<typeof CameraEffectSchema>;

export const DEFAULT_EFFECT: CameraEffect = {
  mode: 'none',
  blur: 0.5,
  edge: 0.4,
  key: '#00b140',
  similarity: 0.4,
  smoothness: 0.08,
  spill: 0.5,
};

export const KEY_PRESETS = [
  { name: 'Green', color: '#00b140' },
  { name: 'Blue', color: '#0047bb' },
] as const;

/** Blur and remove find the person with a segmentation model; chroma and none don't. */
export const needsSegmentation = (mode: EffectMode): boolean =>
  mode === 'blur' || mode === 'remove';

/** The picture has see-through parts (the scene's background shows behind). */
export const isCutOut = (mode: EffectMode): boolean => mode === 'remove' || mode === 'chroma';
