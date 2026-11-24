import { create } from 'zustand';
import type { AccountPlatform, AccountStatus, ConnectFailure } from '../contract';

/**
 * Connected platform accounts, as the page knows them: a channel's name or nothing. Tokens stay
 * in main.
 */
interface AccountsState {
  accounts: Partial<AccountStatus>;
  /** The platform whose sign-in is open in the browser. */
  connecting: AccountPlatform | null;
  refresh: () => Promise<void>;
  /** Sign in in the browser; null when it worked, else why it stopped. */
  connect: (platform: AccountPlatform) => Promise<ConnectFailure | null>;
  cancel: () => void;
  disconnect: (platform: AccountPlatform) => Promise<void>;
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
      set((s) => ({
        connecting: s.connecting === platform ? null : s.connecting,
        ...(result?.ok ? { accounts: { ...s.accounts, [platform]: result.account } } : {}),
      }));
      if (!result) return 'failed';
      return result.ok ? null : result.reason;
    },
    cancel: () => {
      void window.onda.accounts.cancel();
      set({ connecting: null });
    },
    disconnect: async (platform) => {
      await window.onda.accounts.disconnect(platform);
      set((s) => ({ accounts: { ...s.accounts, [platform]: null } }));
    },
  };
});
