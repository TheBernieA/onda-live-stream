import { create } from 'zustand';
import type { AccountPlatform, AccountStatus, ConnectedAccount, ConnectFailure } from '../contract';

/**
 * Connected platform channels, as the page knows them: ids and names. One Google account can
 * hold several YouTube channels; each is connected on its own. Tokens stay in main.
 */
interface AccountsState {
  accounts: Partial<AccountStatus>;
  /** The platform whose sign-in is open in the browser. */
  connecting: AccountPlatform | null;
  refresh: () => Promise<void>;
  /** Sign in in the browser; the channel when it worked, else why it stopped. */
  connect: (
    platform: AccountPlatform,
  ) => Promise<{ account: ConnectedAccount } | { failure: ConnectFailure }>;
  cancel: () => void;
  disconnect: (platform: AccountPlatform, channelId: string) => Promise<void>;
}

let listening = false;

export const useAccountsStore = create<AccountsState>()((set, get) => {
  return {
    accounts: {},
    connecting: null,
    refresh: async () => {
      // Main says when accounts change behind the page's back (Google revoked access).
      if (!listening) {
        listening = true;
        window.onda.accounts.onChange(() => void get().refresh());
      }
      const accounts = await window.onda.accounts.status();
      if (accounts) set({ accounts });
    },
    connect: async (platform) => {
      set({ connecting: platform });
      const result = await window.onda.accounts.connect(platform);
      set((s) => ({ connecting: s.connecting === platform ? null : s.connecting }));
      if (!result) return { failure: 'failed' };
      if (!result.ok) return { failure: result.reason };
      await get().refresh();
      return { account: result.account };
    },
    cancel: () => {
      void window.onda.accounts.cancel();
      set({ connecting: null });
    },
    disconnect: async (platform, channelId) => {
      await window.onda.accounts.disconnect(platform, channelId);
      await get().refresh();
    },
  };
});

const NONE: ConnectedAccount[] = [];

/** A platform's connected channels (a stable empty list when none). */
export const useChannels = (platform: AccountPlatform): ConnectedAccount[] =>
  useAccountsStore((s) => s.accounts[platform] ?? NONE);

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
