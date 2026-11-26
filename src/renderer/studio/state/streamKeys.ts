import { create } from 'zustand';
import type { KeyChannel } from '../contract';
import { useAccountsStore } from './accounts';

/**
 * Which destinations have a stream key saved, and whose channel each key opens. Only that: the
 * keys themselves live in the OS keychain, in main, and never come back to the page.
 */
interface StreamKeysState {
  saved: Record<string, boolean>;
  /** Whose channel each destination's key opens (absent: not asked yet). */
  channels: Record<string, KeyChannel>;
  /** Ask main which of these destinations have a key. */
  refresh: (ids: string[]) => Promise<void>;
  /** Ask main whose channel these destinations' keys open. */
  identify: (ids: string[]) => Promise<void>;
  /** Save a key; false when main couldn't (secure storage unavailable, or not a key). */
  save: (id: string, key: string) => Promise<boolean>;
  /** Use one of a connected channel's keys (main fetches and saves it). */
  takeChannelKey: (id: string, channelId: string, streamId: string) => Promise<boolean>;
  forget: (id: string) => Promise<void>;
}

export const useStreamKeysStore = create<StreamKeysState>()((set, get) => ({
  saved: {},
  channels: {},
  refresh: async (ids) => {
    const saved = ids.length ? await window.onda.streamKeys.saved(ids) : {};
    if (saved) set((s) => ({ saved: { ...s.saved, ...saved } }));
  },
  identify: async (ids) => {
    if (!ids.length) return;
    const found = await window.onda.streamKeys.channels(ids);
    if (found) set((s) => ({ channels: { ...s.channels, ...found } }));
  },
  save: async (id, key) => {
    const ok = (await window.onda.streamKeys.save(id, key)) === true;
    if (ok) {
      set((s) => ({ saved: { ...s.saved, [id]: true } }));
      await get().identify([id]);
    }
    return ok;
  },
  takeChannelKey: async (id, channelId, streamId) => {
    const ok = (await window.onda.streamKeys.useChannelKey(id, channelId, streamId)) === true;
    if (ok) {
      set((s) => ({ saved: { ...s.saved, [id]: true } }));
      await get().identify([id]);
    }
    return ok;
  },
  forget: async (id) => {
    await window.onda.streamKeys.forget(id);
    set((s) => ({
      saved: { ...s.saved, [id]: false },
      channels: { ...s.channels, [id]: { state: 'noKey' } },
    }));
  },
}));

// A channel connected or disconnected changes whose keys Onda can recognise: ask again.
useAccountsStore.subscribe((s, prev) => {
  if (s.accounts === prev.accounts) return;
  const ids = Object.keys(useStreamKeysStore.getState().channels);
  void useStreamKeysStore.getState().identify(ids);
});

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
