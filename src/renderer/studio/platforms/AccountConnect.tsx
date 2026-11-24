import { useEffect } from 'react';
import { CheckCircle2, ExternalLink, LogIn } from 'lucide-react';
import type { AccountPlatform, ConnectFailure } from '../../../electron/ipcContract';
import { Button } from '../components/Button';
import { useAccountsStore } from '../state/accounts';
import { disconnectAccount } from '../state/deletions';
import { useUiStore } from '../state/ui';
import { PLATFORMS } from './platforms';

/** Why a sign-in stopped, as the creator should hear it (cancelled says nothing). */
const FAILURES: Record<Exclude<ConnectFailure, 'cancelled'>, { title: string; body: string }> = {
  notConfigured: {
    title: 'Sign-in isn’t set up in this build',
    body: 'Onda was built without its Google client secret (.env.local).',
  },
  denied: { title: 'Sign-in cancelled', body: 'Nothing was connected.' },
  scopes: {
    title: 'Onda needs every permission',
    body: 'Some permissions were unticked on Google’s page. Connect again and leave them all on.',
  },
  noChannel: {
    title: 'No YouTube channel on that account',
    body: 'Create a channel in YouTube Studio, or pick the account (or brand account) that has one.',
  },
  timeout: {
    title: 'Sign-in timed out',
    body: 'Nothing was connected. Try again when you’re ready.',
  },
  failed: {
    title: 'Couldn’t connect',
    body: 'Google didn’t accept the sign-in. Check your connection and try again.',
  },
};

/**
 * Connect the platform account behind a destination: sign in in the browser, then the channel's
 * name shows here. The stream key stays as it is until Onda fetches it from the account.
 */
export function AccountConnect({ platform }: { platform: AccountPlatform }) {
  const account = useAccountsStore((s) => s.accounts[platform]);
  const waiting = useAccountsStore((s) => s.connecting === platform);
  const refresh = useAccountsStore((s) => s.refresh);
  const connect = useAccountsStore((s) => s.connect);
  const cancel = useAccountsStore((s) => s.cancel);
  const notify = useUiStore((s) => s.notify);
  const name = PLATFORMS[platform].name;

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const start = async (): Promise<void> => {
    const failure = await connect(platform);
    if (failure && failure !== 'cancelled') notify({ tone: 'error', ...FAILURES[failure] });
  };

  if (account) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-ok/25 bg-ok/[0.06] px-3 py-2.5">
        <CheckCircle2 size={16} className="shrink-0 text-ok" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium">{account.name}</div>
          <div className="text-xs text-ink-3">{name} account connected</div>
        </div>
        <Button size="sm" variant="ghost" onClick={() => void disconnectAccount(platform)}>
          Disconnect
        </Button>
      </div>
    );
  }

  if (waiting) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-accent/30 bg-accent/[0.07] px-3 py-2.5">
        <ExternalLink size={16} className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium">Finish signing in in your browser</div>
          <div className="text-xs text-ink-3">Onda comes back here when you’re done.</div>
        </div>
        <Button size="sm" variant="ghost" onClick={cancel}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">Connect your {name} account</div>
        <div className="text-xs text-ink-3">
          Sign in with Google in your browser. Onda never sees your password.
        </div>
      </div>
      <Button size="sm" variant="primary" icon={LogIn} onClick={() => void start()}>
        Connect
      </Button>
    </div>
  );
}
