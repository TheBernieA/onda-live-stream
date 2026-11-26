/** How Onda writes numbers for people. */

/** 0.42 → "42%". */
export const percent = (v: number): string => `${Math.round(v * 100)}%`;

/** 800 → "0.8 s". */
export const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

/** A file size: "1.2 GB", "340.5 MB", "12 KB". */
export const fileSize = (bytes: number): string =>
  bytes >= 1e9
    ? `${(bytes / 1e9).toFixed(1)} GB`
    : bytes >= 1e6
      ? `${(bytes / 1e6).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1e3))} KB`;

/** A stream mode: "720p 30 fps". */
export const streamMode = (height: number, fps: number | undefined): string =>
  `${height}p ${fps ?? 30} fps`;
