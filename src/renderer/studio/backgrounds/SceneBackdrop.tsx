import { useEffect } from 'react';
import { mediaUrl } from '../../../electron/mediaTypes';
import { stageContent } from '../scenes/liveView';
import { useMediaStore } from '../state/media';
import { useStudioStore } from '../state/studio';
import { BACKGROUND_PRESETS } from './presets';
import { NO_BACKGROUND } from './sceneBackground';

/** What fills a scene behind its items: the chosen background, or Onda's canvas. */
export function SceneBackdrop({ sceneId, live = false }: { sceneId: string; live?: boolean }) {
  const bg = useStudioStore((s) => stageContent(s, sceneId, live).background ?? NO_BACKGROUND);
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
  return <OndaCanvas />;
}

/** No background chosen: a faint accent glow and a guide grid. */
function OndaCanvas() {
  return (
    <>
      <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_20%_10%,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_60%),radial-gradient(70%_60%_at_90%_100%,color-mix(in_oklab,var(--accent-2)_16%,transparent),transparent_60%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255_/_0.025)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255_/_0.025)_1px,transparent_1px)] bg-size-[6.25%_11.11%]" />
    </>
  );
}
