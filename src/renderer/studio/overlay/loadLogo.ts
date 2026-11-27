import { clampAspect } from '../scenes/sceneItems';
import { LOGO_MAX_BYTES } from '../state/studio';

const TYPES = ['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg', 'image/gif'];
export const LOGO_ACCEPT = TYPES.join(',');

export interface LoadedLogo {
  src: string;
  name: string;
  /** Height / width. */
  aspect: number;
}

/** Read a picked or dropped image file as a logo, or say plainly why it can't be used. */
export async function loadLogo(file: File): Promise<LoadedLogo> {
  if (!TYPES.includes(file.type)) throw new Error('Use a PNG, SVG, WebP, JPEG or GIF image.');
  if (file.size > LOGO_MAX_BYTES) throw new Error('That image is over 1.5 MB. Try a smaller one.');
  const src = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () =>
      typeof r.result === 'string' ? resolve(r.result) : reject(new Error('Unreadable image.'));
    r.onerror = () => reject(new Error('Couldn’t read that file.'));
    r.readAsDataURL(file);
  });
  const aspect = await new Promise<number>((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      img.naturalWidth > 0
        ? resolve(img.naturalHeight / img.naturalWidth)
        : reject(new Error('That image has no size.'));
    img.onerror = () => reject(new Error('That image couldn’t be opened.'));
    img.src = src;
  });
  return { src, name: file.name, aspect: clampAspect(aspect) };
}
