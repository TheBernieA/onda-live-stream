import { useEffect, useRef } from 'react';
import { useCoverStore } from '../state/cover';
import { useMixerStore } from '../state/mixer';
import { usePlayerStore } from '../state/player';
import { useStudioStore } from '../state/studio';
import { useCameraViewsStore } from '../state/cameraViews';
import { usePlaybackStore } from '../state/playback';
import type { Playback } from '../media/playback';
import { Picture } from '../studio/Picture';
import { ProgramPartSchema, type ProgramPart } from './programState';
import { ProgramSound } from './ProgramSound';

/** One part from the studio into this window's own stores (the shared components read them). */
function apply(p: ProgramPart): void {
  switch (p.part) {
    case 'live':
      useStudioStore.setState({
        live: p.live,
        activeSceneId: p.live.sceneId,
        previewSceneId: p.live.sceneId,
        studioMode: true,
        logo: { ...p.logo, src: useStudioStore.getState().logo.src },
        transition: p.fadeMs ? { kind: 'fade', ms: p.fadeMs } : { kind: 'cut', ms: 300 },
      });
      return;
    case 'cover':
      useCoverStore.setState({ ...p.settings, on: p.on, endsAt: p.endsAt });
      return;
    case 'player':
      usePlayerStore.setState({
        mediaId: p.mediaId,
        playing: p.playing,
        position: p.position,
        at: p.at,
        loop: p.loop,
        volume: p.volume,
      });
      return;
    case 'logoImage':
      useStudioStore.setState({ logo: { ...useStudioStore.getState().logo, src: p.src } });
      return;
    case 'playback':
      usePlaybackStore.setState({ out: keepUnchanged(usePlaybackStore.getState().out, p.items) });
      return;
    case 'mixer':
      useMixerStore.setState(p.mixer);
      return;
    case 'views':
      useCameraViewsStore.setState({ views: p.views });
      return;
  }
}

/**
 * The stream window: Live's picture at the stream's size, drawn with the studio's own Picture,
 * and the stream's sound (ProgramSound). Nothing here is interactive or saved.
 */
export function ProgramApp() {
  const stage = useRef<HTMLDivElement>(null);
  const live = useStudioStore((s) => s.live);
  const fadeMs = useStudioStore((s) => (s.transition.kind === 'fade' ? s.transition.ms : 0));

  useEffect(() => {
    const stop = window.ondaProgram.onPart((raw) => {
      const parsed = ProgramPartSchema.safeParse(raw);
      if (parsed.success) apply(parsed.data);
    });
    window.ondaProgram.ready();
    return stop;
  }, []);

  return (
    <div ref={stage} className="fixed inset-0 overflow-hidden bg-black [container-type:size]">
      {live && (
        <Picture sceneId={live.sceneId} stageKey="live" stage={stage} audible fadeMs={fadeMs} />
      )}
      <ProgramSound />
    </div>
  );
}

/**
 * Each part arrives as new objects: keep the entries that didn't change, so only the video whose
 * playback changed re-syncs (as in the studio), not every video on the stream at once.
 */
function keepUnchanged(
  was: Record<string, Playback>,
  next: Record<string, Playback>,
): Record<string, Playback> {
  const out: Record<string, Playback> = {};
  for (const [id, p] of Object.entries(next)) {
    const old = was[id];
    out[id] =
      old && old.playing === p.playing && old.position === p.position && old.at === p.at ? old : p;
  }
  return out;
}
