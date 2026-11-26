/**
 * How a text graphic comes on and goes off: the same movement, played forwards to enter and
 * backwards to leave. Drawn with CSS keyframes (styles.css, `tx-…`), so the stream window plays
 * exactly what the studio shows.
 */
export const TEXT_MOTIONS = ['none', 'fade', 'rise', 'slide', 'wipe', 'pop'] as const;
export type TextMotion = (typeof TEXT_MOTIONS)[number];

export const MOTION_LABEL: Record<TextMotion, string> = {
  none: 'Cut',
  fade: 'Fade',
  rise: 'Rise',
  slide: 'Slide',
  wipe: 'Wipe',
  pop: 'Pop',
};

export const MOTION_HINT: Record<TextMotion, string> = {
  none: 'Appears and disappears at once.',
  fade: 'Fades in and out.',
  rise: 'Rises into place as it fades in; sinks away to leave.',
  slide: 'Slides in from the left; slides back out.',
  wipe: 'Revealed from left to right; wiped away to leave.',
  pop: 'Scales up into place with a little bounce.',
};

/** How long coming on and going off take. */
export const ENTER_MS = 560;
export const EXIT_MS = 380;

/** The CSS animation for entering or leaving (undefined: none). */
export function motionAnimation(motion: TextMotion, phase: 'in' | 'out'): string | undefined {
  if (motion === 'none') return undefined;
  return phase === 'in'
    ? `tx-${motion} ${ENTER_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) both`
    : `tx-${motion} ${EXIT_MS}ms cubic-bezier(0.4, 0, 1, 1) reverse both`;
}
