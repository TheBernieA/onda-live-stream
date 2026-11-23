import { create } from 'zustand';

/**
 * Which destinations have a stream key saved. Only yes or no: the keys themselves live in the
 * OS keychain, in main, and never come back to the page.
 */
interface StreamKeysState {
  saved: Record<string, boolean>;
  /** Ask main which of these destinations have a key. */
  refresh: (ids: string[]) => Promise<void>;
  /** Save a key; false when main couldn't (secure storage unavailable, or not a key). */
  save: (id: string, key: string) => Promise<boolean>;
  forget: (id: string) => Promise<void>;
}

export const useStreamKeysStore = create<StreamKeysState>()((set) => ({
  saved: {},
  refresh: async (ids) => {
    const saved = ids.length ? await window.onda.streamKeys.saved(ids) : {};
    if (saved) set({ saved });
  },
  save: async (id, key) => {
    const ok = (await window.onda.streamKeys.save(id, key)) === true;
    if (ok) set((s) => ({ saved: { ...s.saved, [id]: true } }));
    return ok;
  },
  forget: async (id) => {
    await window.onda.streamKeys.forget(id);
    set((s) => ({ saved: { ...s.saved, [id]: false } }));
  },
}));
