import { useEffect, type RefObject } from 'react';

/**
 * A <video> or <audio> leaving the page lets go of its file and decoder at once: pause, drop the
 * source, load nothing. Left to the garbage collector (slow for elements wired into WebAudio, as
 * the stream window's are), hundreds of scene changes over a stream kept decoders around.
 */
export function useReleaseMedia(el: RefObject<HTMLMediaElement | null>): void {
  useEffect(() => {
    const m = el.current;
    return () => {
      if (!m) return;
      m.pause();
      m.removeAttribute('src');
      m.load();
    };
  }, [el]);
}
