import { useEffect, useRef } from 'react';
import { mediaUrl } from '../contract';
import { usePlayerStore } from '../state/player';
import { useMonitorSink } from '../lib/useMonitorSink';

/** Plays the background track (Media › audio) on the monitoring device. */
export function BackgroundAudio() {
  const mediaId = usePlayerStore((s) => s.mediaId);
  const playing = usePlayerStore((s) => s.playing);
  const loop = usePlayerStore((s) => s.loop);
  const volume = usePlayerStore((s) => s.volume);
  const stop = usePlayerStore((s) => s.stop);
  const el = useRef<HTMLAudioElement>(null);
  useMonitorSink(el, true, mediaId);

  useEffect(() => {
    const a = el.current;
    if (!a) return;
    a.volume = volume;
  }, [volume, mediaId]); // a new track's element starts at full volume otherwise
  useEffect(() => {
    const a = el.current;
    if (!a || !mediaId) return;
    if (playing) void a.play().catch(() => undefined);
    else a.pause();
  }, [playing, mediaId]);

  if (!mediaId) return null;
  return (
    <audio
      ref={el}
      src={mediaUrl(mediaId)}
      loop={loop}
      autoPlay={playing}
      onEnded={() => !loop && stop()}
    />
  );
}
