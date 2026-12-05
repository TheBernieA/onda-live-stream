import { useEffect, type RefObject } from 'react';
import { streamMix } from './streamMix';

/**
 * In the stream window, a media element's sound goes into the stream mix (it can't be heard
 * otherwise: the window is muted). Elsewhere this does nothing. `remount` changes when the
 * element is replaced.
 */
export function useStreamMix(el: RefObject<HTMLMediaElement | null>, remount?: unknown): void {
  useEffect(() => {
    const e = el.current;
    return e ? streamMix()?.attach(e) : undefined;
  }, [el, remount]);
}
