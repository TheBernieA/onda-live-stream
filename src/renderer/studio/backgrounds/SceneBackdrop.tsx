import { stageContent } from '../scenes/liveView';
import { useStudioStore } from '../state/studio';
import { BackgroundView } from './BackgroundView';
import { NO_BACKGROUND } from './sceneBackground';

/** What fills a scene behind its items: the chosen background, or Onda's canvas. */
export function SceneBackdrop({
  sceneId,
  live = false,
  still = false,
}: {
  sceneId: string;
  live?: boolean;
  /** A thumbnail (scene cards): videos show a still. */
  still?: boolean;
}) {
  const bg = useStudioStore((s) => stageContent(s, sceneId, live).background ?? NO_BACKGROUND);
  return <BackgroundView bg={bg} fallback={<OndaCanvas />} still={still} />;
}

/** No background chosen: plain dark graphite (the stream shows it as it is). */
function OndaCanvas() {
  return <div className="absolute inset-0 bg-[#141416]" />;
}
