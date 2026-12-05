import { useEffect, type RefObject } from 'react';
import { inStreamWindow, streamMix } from './streamMix';
import { studioMix } from './studioMix';

/**
 * A media element's sound into the mix: in the stream window, the stream's (it can't be heard
 * otherwise: the window is muted); in the studio, the Media channel's meter while it's `heard`
 * (Preview's muted copies aren't). `remount` changes when the element is replaced.
 */
export function useStreamMix(
  el: RefObject<HTMLMediaElement | null>,
  remount?: unknown,
  heard = true,
): void {
  useEffect(() => {
    const e = el.current;
    if (!e) return undefined;
    if (inStreamWindow) return streamMix()?.attach(e);
    return heard ? studioMix().attachMedia(e) : undefined;
  }, [el, remount, heard]);
}
