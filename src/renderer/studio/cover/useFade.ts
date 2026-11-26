import { useEffect, useState } from 'react';

/**
 * Something that fades in when `on` and out when not: `mounted` while it's showing or fading
 * out, `visible` to drive an opacity transition of `ms` (it starts at 0 so the fade-in runs).
 */
export function useFade(on: boolean, ms: number): { mounted: boolean; visible: boolean } {
  const [state, setState] = useState({ mounted: on, visible: on });
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      if (on) {
        // Mount at 0, then go to 1 on the next frame so the transition plays.
        setState({ mounted: true, visible: false });
        frame = requestAnimationFrame(() => setState({ mounted: true, visible: true }));
      } else {
        setState((s) => ({ ...s, visible: false }));
      }
    });
    const unmount = on ? null : setTimeout(() => setState({ mounted: false, visible: false }), ms);
    return () => {
      cancelAnimationFrame(frame);
      if (unmount) clearTimeout(unmount);
    };
  }, [on, ms]);
  return state;
}
