/**
 * Camera frames the studio's effects process: every one (1), or every other one (2) while the
 * studio eases off for a struggling stream. Only the studio sets it (state/relief.ts); the
 * stream window never does, so the stream's own effects always run at full rate.
 */
let stride = 1;

export const frameStride = (): number => stride;

export function setFrameStride(n: 1 | 2): void {
  stride = n;
}
