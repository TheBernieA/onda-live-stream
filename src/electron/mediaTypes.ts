/**
 * Media Onda can play or show (what Chromium decodes), by file extension. Shared by main (which
 * imports and serves files) and the page (which builds the file picker's filter).
 */
export const MEDIA_KINDS = ['video', 'audio', 'image'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MEDIA_TYPES: Record<string, { kind: MediaKind; mime: string }> = {
  '.mp4': { kind: 'video', mime: 'video/mp4' },
  '.m4v': { kind: 'video', mime: 'video/mp4' },
  '.mov': { kind: 'video', mime: 'video/quicktime' },
  '.webm': { kind: 'video', mime: 'video/webm' },
  '.mp3': { kind: 'audio', mime: 'audio/mpeg' },
  '.m4a': { kind: 'audio', mime: 'audio/mp4' },
  '.aac': { kind: 'audio', mime: 'audio/aac' },
  '.wav': { kind: 'audio', mime: 'audio/wav' },
  '.ogg': { kind: 'audio', mime: 'audio/ogg' },
  '.opus': { kind: 'audio', mime: 'audio/ogg' },
  '.flac': { kind: 'audio', mime: 'audio/flac' },
  '.png': { kind: 'image', mime: 'image/png' },
  '.jpg': { kind: 'image', mime: 'image/jpeg' },
  '.jpeg': { kind: 'image', mime: 'image/jpeg' },
  '.gif': { kind: 'image', mime: 'image/gif' },
  '.webp': { kind: 'image', mime: 'image/webp' },
};

export const MEDIA_EXTENSIONS = Object.keys(MEDIA_TYPES);

/** A file's media type from its name, or null if Onda can't use it. */
export function mediaTypeOf(name: string): { kind: MediaKind; mime: string } | null {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? null : (MEDIA_TYPES[name.slice(dot).toLowerCase()] ?? null);
}

/** The address a page uses for an imported file (served by main; never a path). */
export const MEDIA_SCHEME = 'onda-media';
export const mediaUrl = (id: string): string => `${MEDIA_SCHEME}://item/${encodeURIComponent(id)}`;

/** What the page knows about an imported file. */
export interface MediaItem {
  id: string;
  name: string;
  kind: MediaKind;
  /** Bytes. */
  size: number;
}
