import { useEffect, type ReactNode } from 'react';
import { mediaUrl } from '../contract';
import { useMediaItems, useMediaStore } from '../state/media';
import { BACKGROUND_PRESETS } from './presets';
import type { SceneBackground } from './sceneBackground';

/**
 * A background choice drawn to fill its box: one of Onda's, or a picture or video from Media
 * (videos loop, silent). `fallback` shows for none, or while a file isn't known yet. Scenes and
 * the cover both draw their pictures with it.
 */
export function BackgroundView({
  bg,
  fallback,
  still = false,
}: {
  bg: SceneBackground;
  fallback: ReactNode;
  /** A thumbnail: a video shows one frame instead of playing. */
  still?: boolean;
}) {
  const items = useMediaItems();
  const item = bg.kind === 'media' ? items.find((m) => m.id === bg.mediaId) : undefined;
  // A file this page hasn't heard of (imported since it loaded the library): read it again.
  const unknownId = bg.kind === 'media' && !item ? bg.mediaId : null;
  const loaded = useMediaStore((s) => s.loaded);
  useEffect(() => {
    if (unknownId && loaded) void useMediaStore.getState().refresh();
  }, [unknownId, loaded]);

  const cover = 'absolute inset-0 size-full object-cover select-none';
  if (bg.kind === 'preset') {
    const preset = BACKGROUND_PRESETS.find((p) => p.id === bg.id);
    if (preset) return <img src={preset.url} alt="" draggable={false} className={cover} />;
  }
  if (bg.kind === 'media' && item) {
    const src = mediaUrl(item.id);
    return item.kind === 'video' ? (
      still ? (
        <video src={`${src}#t=1`} preload="metadata" muted className={cover} />
      ) : (
        <video src={src} autoPlay loop muted playsInline className={cover} />
      )
    ) : (
      <img src={src} alt="" draggable={false} className={cover} />
    );
  }
  return <>{fallback}</>;
}
