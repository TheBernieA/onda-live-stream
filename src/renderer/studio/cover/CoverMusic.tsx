import { useEffect, useRef } from 'react';
import { mediaUrl } from '../../../electron/mediaTypes';
import { useCoverStore } from '../state/cover';
import { usePrefsStore } from '../state/prefs';
import { fadeLevel } from './cover';

/**
 * The cover's music on the monitoring device: from the start, fading in when the cover goes on,
 * fading out (then pausing) when it lifts. Silent when no track is chosen. The fade runs only
 * while it's fading (no busy loop otherwise).
 */
export function CoverMusic() {
  const on = useCoverStore((s) => s.on);
  const musicId = useCoverStore((s) => s.musicId);
  const volume = useCoverStore((s) => s.volume);
  const fadeMs = useCoverStore((s) => s.fadeMs);
  const monitor = usePrefsStore((s) => s.monitorDeviceId);
  const el = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const a = el.current;
    if (a) void a.setSinkId(monitor === 'default' ? '' : monitor).catch(() => undefined);
  }, [monitor, musicId]);

  useEffect(() => {
    const a = el.current;
    if (!a) return;
    if (on && a.paused) {
      a.currentTime = 0;
      a.volume = 0;
      void a.play().catch(() => undefined);
    }
    const from = a.volume;
    const to = on ? volume : 0;
    const start = performance.now();
    let frame = 0;
    const step = (): void => {
      const elapsed = performance.now() - start;
      a.volume = Math.min(1, Math.max(0, fadeLevel(from, to, elapsed, fadeMs)));
      if (elapsed < fadeMs) frame = requestAnimationFrame(step);
      else if (!on) a.pause();
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [on, volume, fadeMs, musicId]);

  if (!musicId) return null;
  return <audio ref={el} src={mediaUrl(musicId)} loop preload="auto" />;
}
