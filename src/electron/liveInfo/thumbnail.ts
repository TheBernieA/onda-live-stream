import { nativeImage } from 'electron';

/** The platforms' thumbnail limits: 1280×720 is what they show; uploads must stay under 2 MB. */
const MAX_WIDTH = 1280;
const MAX_HEIGHT = 720;
const MAX_BYTES = 2_000_000;

/**
 * A picture from the library as a thumbnail upload: scaled down to fit 1280×720 (never up),
 * as a JPEG under 2 MB (quality lowered until it fits). Null if it can't be read.
 */
export function thumbnailFrom(path: string): { bytes: Buffer; mime: 'image/jpeg' } | null {
  let image = nativeImage.createFromPath(path);
  if (image.isEmpty()) return null;
  const { width, height } = image.getSize();
  const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
  if (scale < 1) {
    image = image.resize({
      width: Math.round(width * scale),
      height: Math.round(height * scale),
      quality: 'best',
    });
  }
  for (const q of [90, 80, 70, 55, 40]) {
    const bytes = image.toJPEG(q);
    if (bytes.length <= MAX_BYTES) return { bytes, mime: 'image/jpeg' };
  }
  return null;
}
