import { stageContent } from '../scenes/liveView';
import { useStudioStore } from '../state/studio';
import { BackgroundView } from './BackgroundView';
import { NO_BACKGROUND } from './sceneBackground';

/** What fills a scene behind its items: the chosen background, or Onda's canvas. */
export function SceneBackdrop({ sceneId, live = false }: { sceneId: string; live?: boolean }) {
  const bg = useStudioStore((s) => stageContent(s, sceneId, live).background ?? NO_BACKGROUND);
  return <BackgroundView bg={bg} fallback={<OndaCanvas />} />;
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
