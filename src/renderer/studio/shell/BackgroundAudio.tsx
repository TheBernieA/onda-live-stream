import { useEffect, useMemo, useRef } from 'react';
import { mediaUrl } from '../contract';
import { usePlayerStore } from '../state/player';
import { useMonitorSink } from '../lib/useMonitorSink';
import { streamMediaProps } from '../lib/streamMix';
import { useStreamMix } from '../lib/useStreamMix';
import { useMediaLevel } from '../lib/useMediaLevel';
import { followPlayback, useFollowPlayback } from '../media/useFollowPlayback';

/**
 * Plays the background track (Media › audio) on the monitoring device, where the player says it
 * is (the media controls play, pause and seek it; the stream window follows the same).
 */
export function BackgroundAudio() {
  const mediaId = usePlayerStore((s) => s.mediaId);
  const playing = usePlayerStore((s) => s.playing);
  const position = usePlayerStore((s) => s.position);
  const at = usePlayerStore((s) => s.at);
  const loop = usePlayerStore((s) => s.loop);
  const volume = usePlayerStore((s) => s.volume);
  const stop = usePlayerStore((s) => s.stop);
  const setDuration = usePlayerStore((s) => s.setDuration);
  const el = useRef<HTMLAudioElement>(null);
  useMonitorSink(el, true, mediaId);
  useStreamMix(el, mediaId);
  const playback = useMemo(
    () => (mediaId ? { playing, position, at } : undefined),
    [mediaId, playing, position, at],
  );
  useFollowPlayback(el, playback, loop);

  const level = useMediaLevel();
  useEffect(() => {
    const a = el.current;
    if (!a) return;
    a.volume = Math.min(1, volume * level);
  }, [volume, level, mediaId]); // a new track's element starts at full volume otherwise

  if (!mediaId) return null;
  return (
    <audio
      ref={el}
      {...streamMediaProps}
      src={mediaUrl(mediaId)}
      loop={loop}
      onLoadedMetadata={(e) => {
        setDuration(e.currentTarget.duration);
        if (playback) followPlayback(e.currentTarget, playback, loop);
      }}
      onEnded={() => !loop && stop()}
    />
  );
}
