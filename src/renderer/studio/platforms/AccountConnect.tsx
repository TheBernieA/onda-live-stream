import { useEffect } from 'react';
import { CheckCircle2, ExternalLink, LogIn, Plus } from 'lucide-react';
import type { AccountPlatform, ConnectFailure } from '../contract';
import { Button } from '../components/Button';
import { useAccountsStore, useChannels } from '../state/accounts';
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
 * The platform channels behind a destination: each connected channel (with Disconnect), and
 * connecting another. One Google account can hold several YouTube channels (Brand Accounts);
 * Google asks which one at each sign-in.
 */
export function AccountConnect({ platform }: { platform: AccountPlatform }) {
  const channels = useChannels(platform);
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
    const result = await connect(platform);
    if ('failure' in result && result.failure !== 'cancelled')
      notify({ tone: 'error', ...FAILURES[result.failure] });
  };

  if (waiting) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-accent/30 bg-accent/[0.07] px-3 py-2.5">
        <ExternalLink size={16} className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium">Finish signing in in your browser</div>
          <div className="text-xs text-ink-3">
            Pick the channel you stream to. Onda comes back here when you’re done.
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={cancel}>
          Cancel
        </Button>
      </div>
    );
  }

  if (channels.length) {
    return (
      <div className="flex flex-col gap-1.5">
        <ul className="flex flex-col divide-y divide-ok/15 rounded-xl border border-ok/25 bg-ok/[0.06]">
          {channels.map((ch) => (
            <li key={ch.id} className="flex items-center gap-2.5 px-3 py-2">
              <CheckCircle2 size={15} className="shrink-0 text-ok" />
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{ch.name}</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void disconnectAccount(platform, ch)}
              >
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => void start()}
          className="flex items-center gap-1.5 self-start px-1 text-xs text-accent hover:underline"
          data-tip={`Another channel, from this Google account (a Brand Account) or another one`}
        >
          <Plus size={12} /> Connect another {name} channel
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">Connect your {name} channel</div>
        <div className="text-xs text-ink-3">
          Sign in with Google and pick the channel. Onda then finds its stream key, chat and
          viewers. Onda never sees your password.
        </div>
      </div>
      <Button size="sm" variant="primary" icon={LogIn} onClick={() => void start()}>
        Connect
      </Button>
    </div>
  );
}
