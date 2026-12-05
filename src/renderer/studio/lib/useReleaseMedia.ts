import { useEffect, type RefObject } from 'react';

/**
 * A <video> or <audio> leaving the page lets go of its file and decoder at once: pause, drop the
 * source, load nothing. Left to the garbage collector, hundreds of scene changes over a stream
 * kept decoders around.
 *
 * Only once the element has really left the page (checked a moment later): an effect's cleanup
 * also runs when React only re-runs the effect (StrictMode in development does it on every
 * mount), and emptying a player that stays on screen left the video blank.
 */
export function useReleaseMedia(el: RefObject<HTMLMediaElement | null>): void {
  useEffect(() => {
    const m = el.current;
    return () => {
      if (!m) return;
      setTimeout(() => {
        if (m.isConnected) return; // still showing: React re-ran the effect, nothing left
        m.pause();
        m.removeAttribute('src');
        m.load();
      }, 0);
    };
  }, [el]);
}
