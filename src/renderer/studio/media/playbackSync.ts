import { useStudioStore } from '../state/studio';
import { usePlaybackStore } from '../state/playback';
import { useUiStore } from '../state/ui';
import { usePlayerStore } from '../state/player';
import { groupVideos } from './stageVideos';

/**
 * Gives every video on a picture a playback entry (playing from when it appears) and drops the
 * ones that left, so the media bar and the stream window agree on where each one is. Selecting
 * a video makes it the one the media bar controls; it stays so until another video is selected
 * or it leaves the pictures. Starting a background track turns the bar to the track. Studio window only (the stream window gets 'out' from the feed).
 */
export function startPlaybackSync(): () => void {
  // Only a new selection takes the bar (a later change of scenes mustn't take it back).
  let lastPicked: string | undefined;
  const sync = () => {
    const s = useStudioStore.getState();
    const { ensure, focus, focused } = usePlaybackStore.getState();
    const out = groupVideos(s, 'out').map((i) => i.id);
    const edit = groupVideos(s, 'edit').map((i) => i.id);
    ensure('out', out);
    ensure('edit', edit);
    const picked = useUiStore.getState().selected?.itemId;
    const fresh = picked !== lastPicked;
    lastPicked = picked;
    if (fresh && picked && (out.includes(picked) || edit.includes(picked))) focus(picked);
    else if (focused && !out.includes(focused) && !edit.includes(focused)) focus(null);
  };
  sync();
  const stops = [
    useStudioStore.subscribe(sync),
    useUiStore.subscribe(sync),
    // A track started (Media › play): the bar turns to it.
    usePlayerStore.subscribe((p, was) => {
      if (p.mediaId && p.mediaId !== was.mediaId) usePlaybackStore.getState().setBarTarget('track');
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
