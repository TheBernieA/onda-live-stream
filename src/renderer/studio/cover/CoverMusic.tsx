import { useEffect, useRef } from 'react';
import { useMediaLevel } from '../lib/useMediaLevel';
import { mediaUrl } from '../contract';
import { useCoverStore } from '../state/cover';
import { useMonitorSink } from '../lib/useMonitorSink';
import { fadeLevel } from './cover';
import { streamMediaProps } from '../lib/streamMix';
import { useStreamMix } from '../lib/useStreamMix';

/**
 * The cover's music on the monitoring device: from the start, fading in when the cover goes on,
 * fading out (then pausing) when it lifts. Silent when no track is chosen. The fade runs only
 * while it's fading (no busy loop otherwise).
 */
export function CoverMusic() {
  const on = useCoverStore((s) => s.on);
  const musicId = useCoverStore((s) => s.musicId);
  const volume = useCoverStore((s) => s.volume);
  const level = useMediaLevel();
  const fadeMs = useCoverStore((s) => s.fadeMs);
  const el = useRef<HTMLAudioElement>(null);
  useMonitorSink(el, true, musicId);
  useStreamMix(el, musicId);

  useEffect(() => {
    const a = el.current;
    if (!a) return;
    if (on && a.paused) {
      a.currentTime = 0;
      a.volume = 0;
      void a.play().catch(() => undefined);
    }
    const from = a.volume;
    const to = on ? volume * level : 0;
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
  }, [on, volume, level, fadeMs, musicId]);

  if (!musicId) return null;
  return <audio ref={el} {...streamMediaProps} src={mediaUrl(musicId)} loop preload="auto" />;
}
