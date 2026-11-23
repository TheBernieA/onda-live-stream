import { z } from 'zod';

/**
 * What fills a scene behind everything else: Onda's own canvas (none), one of the backgrounds
 * that come with Onda, or a picture or video from the creator's media library. A camera with its
 * background removed or keyed out shows this behind the person.
 */
export const SceneBackgroundSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  // Preset ids are checked when drawn: an unknown one (removed in an update) draws as none.
  z.object({ kind: z.literal('preset'), id: z.string().min(1).max(64) }),
  z.object({ kind: z.literal('media'), mediaId: z.string().min(1).max(64) }),
]);
export type SceneBackground = z.infer<typeof SceneBackgroundSchema>;

export const NO_BACKGROUND: SceneBackground = { kind: 'none' };

/** Backgrounds by scene id; scenes without an entry have none. */
export type SceneBackgrounds = Record<string, SceneBackground>;

export function setBackground(
  all: SceneBackgrounds,
  sceneIds: readonly string[],
  bg: SceneBackground,
): SceneBackgrounds {
  const targets = new Set(sceneIds);
  const kept = Object.entries(all).filter(([id]) => !targets.has(id));
  const added = bg.kind === 'none' ? [] : sceneIds.map((id) => [id, bg] as const);
  return Object.fromEntries([...kept, ...added]);
}

/** A file left the media library: scenes that used it go back to none. */
export function withoutMedia(all: SceneBackgrounds, mediaId: string): SceneBackgrounds {
  return Object.fromEntries(
    Object.entries(all).filter(([, bg]) => bg.kind !== 'media' || bg.mediaId !== mediaId),
  );
}

export function withoutScene(all: SceneBackgrounds, sceneId: string): SceneBackgrounds {
  return Object.fromEntries(Object.entries(all).filter(([id]) => id !== sceneId));
}

export const sameBackground = (a: SceneBackground, b: SceneBackground): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
