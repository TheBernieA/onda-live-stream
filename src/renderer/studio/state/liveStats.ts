import { create } from 'zustand';
import type { AccountPlatform, LiveStats } from '../contract';

interface LiveStatsState {
  /** The newest readings per platform (absent: none yet). */
  stats: Partial<Record<AccountPlatform, LiveStats>>;
}

/** Viewers and likes from main, while live on a signed-in platform. */
export const useLiveStatsStore = create<LiveStatsState>()(() => ({ stats: {} }));

/** Listen for readings (App does, for the page's life). */
export function followLiveStats(): () => void {
  return window.onda.liveStats.on((s) =>
    useLiveStatsStore.setState((st) => ({ stats: { ...st.stats, [s.platform]: s } })),
  );
}

/** Why there are no readings, in words (null when there are, or nothing to say). */
export function liveStatsProblem(s: LiveStats | undefined): string | null {
  switch (s?.state) {
    case 'otherChannel':
      return 'Your stream key is from a different YouTube channel than the one connected, so Onda can’t see the stream’s chat, viewers or likes. Connect that channel (for a Brand Account, pick it when you sign in), or use its stream key.';
    case 'noBroadcast':
      return 'YouTube shows nothing live on the connected channel yet.';
    case 'notConnected':
      return 'Connect your YouTube channel to see viewers and likes.';
    case 'quota':
      return 'YouTube’s daily API allowance is used up; readings come back tomorrow.';
    case 'error':
      return 'Can’t reach YouTube for the readings; retrying.';
    case 'live':
    case 'off':
    case undefined:
      return null;
  }
}
