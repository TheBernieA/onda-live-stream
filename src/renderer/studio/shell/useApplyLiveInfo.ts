import { useEffect, useRef } from 'react';
import { useLiveInfoStore } from '../state/liveInfo';
import { useSessionStore } from '../state/session';
import { useUiStore } from '../state/ui';
import { PLATFORMS } from '../platforms/platforms';

/**
 * When the stream goes live, put the stream info on the channels (once per session), and say
 * so only if it didn't fully work.
 */
export function useApplyLiveInfo(): void {
  const live = useSessionStore((s) => s.status?.state === 'live' && s.status.streaming);
  const done = useRef(false);
  useEffect(() => {
    if (!live) {
      done.current = false;
      return;
    }
    if (done.current) return;
    done.current = true;
    void useLiveInfoStore
      .getState()
      .apply(true)
      .then((results) => {
        for (const r of results) {
          if (r.state === 'applied' || r.state === 'notConnected') continue;
          useUiStore.getState().notify({
            tone: r.state === 'partly' ? 'info' : 'error',
            title:
              r.state === 'partly'
                ? `Stream info partly updated on ${PLATFORMS[r.platform].name}`
                : `Stream info not updated on ${PLATFORMS[r.platform].name}`,
            body: r.reason ?? 'Open Stream info to try again.',
          });
        }
      });
  }, [live]);
}
