import { useEffect, useRef } from 'react';
import { mediaUrl } from '../../../electron/mediaTypes';
import { usePlayerStore } from '../state/player';
import { usePrefsStore } from '../state/prefs';

/** Plays the background track (Media › audio) on the monitoring device. */
export function BackgroundAudio() {
  const mediaId = usePlayerStore((s) => s.mediaId);
  const playing = usePlayerStore((s) => s.playing);
  const loop = usePlayerStore((s) => s.loop);
  const volume = usePlayerStore((s) => s.volume);
  const stop = usePlayerStore((s) => s.stop);
  const monitor = usePrefsStore((s) => s.monitorDeviceId);
  const el = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const a = el.current;
    if (!a) return;
    a.volume = volume;
  }, [volume]);
  useEffect(() => {
    const a = el.current;
    if (a) void a.setSinkId(monitor === 'default' ? '' : monitor).catch(() => undefined);
  }, [monitor]);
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
