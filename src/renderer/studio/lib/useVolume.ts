import { useEffect, type RefObject } from 'react';

/** Set a media element's volume (0–1). */
function setVolume(m: HTMLMediaElement, volume: number): void {
  m.volume = Math.min(1, Math.max(0, volume));
}

/** Keep a media element at `volume` (0–1). */
export function useVolume(el: RefObject<HTMLMediaElement | null>, volume: number): void {
  useEffect(() => {
    if (el.current) setVolume(el.current, volume);
  }, [el, volume]);
}
