import { useStudioStore } from '../state/studio';
import { usePlaybackStore } from '../state/playback';
import { groupVideos } from './stageVideos';

/**
 * Gives every video on a picture a playback entry (playing from when it appears) and drops the
 * ones that left, so the media controls and the stream window agree on where each one is.
 * Studio window only (the stream window gets 'out' from the feed).
 */
export function startPlaybackSync(): () => void {
  const sync = () => {
    const s = useStudioStore.getState();
    const { ensure } = usePlaybackStore.getState();
    ensure(
      'out',
      groupVideos(s, 'out').map((i) => i.id),
    );
    ensure(
      'edit',
      groupVideos(s, 'edit').map((i) => i.id),
    );
  };
  sync();
  return useStudioStore.subscribe(sync);
}
