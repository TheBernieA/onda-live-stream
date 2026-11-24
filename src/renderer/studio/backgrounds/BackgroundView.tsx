import { useEffect, type ReactNode } from 'react';
import { mediaUrl } from '../../../electron/mediaTypes';
import { useMediaStore } from '../state/media';
import { BACKGROUND_PRESETS } from './presets';
import type { SceneBackground } from './sceneBackground';

/**
 * A background choice drawn to fill its box: one of Onda's, or a picture or video from Media
 * (videos loop, silent). `fallback` shows for none, or while a file isn't known yet. Scenes and
 * the cover both draw their pictures with it.
 */
export function BackgroundView({ bg, fallback }: { bg: SceneBackground; fallback: ReactNode }) {
  const item = useMediaStore((s) =>
    bg.kind === 'media' ? s.items.find((m) => m.id === bg.mediaId) : undefined,
  );
  const load = useMediaStore((s) => s.load);
  useEffect(() => {
    if (bg.kind === 'media') void load();
  }, [bg.kind, load]);

  const cover = 'absolute inset-0 size-full object-cover select-none';
  if (bg.kind === 'preset') {
    const preset = BACKGROUND_PRESETS.find((p) => p.id === bg.id);
    if (preset) return <img src={preset.url} alt="" draggable={false} className={cover} />;
  }
  if (bg.kind === 'media' && item) {
    const src = mediaUrl(item.id);
    return item.kind === 'video' ? (
      <video src={src} autoPlay loop muted playsInline className={cover} />
    ) : (
      <img src={src} alt="" draggable={false} className={cover} />
    );
  }
  return <>{fallback}</>;
}
