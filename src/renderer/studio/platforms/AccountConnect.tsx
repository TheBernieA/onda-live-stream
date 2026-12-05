import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, LogIn, Plus } from 'lucide-react';
import type { AccountPlatform, ConnectFailure } from '../contract';
import { Button } from '../components/Button';
import { useAccountsStore, useChannels } from '../state/accounts';
import { disconnectAccount } from '../state/deletions';
import { useUiStore } from '../state/ui';
import { PLATFORMS } from './platforms';

type Failure = Exclude<ConnectFailure, 'cancelled'>;
type Words = { title: string; body: string };

/** Why a sign-in stopped, as the creator should hear it (cancelled says nothing). */
function failureWords(platform: AccountPlatform, f: Failure): Words {
  const name = PLATFORMS[platform].name;
  const by = platform === 'facebook' ? 'Facebook' : 'Google';
  const words: Record<Failure, Words> = {
    notConfigured: {
      title: 'Sign-in isn’t set up in this build',
      body:
        platform === 'facebook'
          ? 'Onda was built without its Facebook app ID and client token (.env.local).'
          : 'Onda was built without its Google client secret (.env.local).',
    },
    denied: { title: 'Sign-in cancelled', body: 'Nothing was connected.' },
    scopes: {
      title: 'Onda needs every permission',
      body: `Some permissions were turned off on ${by}’s page. Connect again and leave them all on.`,
    },
    noChannel: {
      title: 'No YouTube channel on that account',
      body: 'Create a channel in YouTube Studio, or pick the account (or brand account) that has one.',
    },
    noPages: {
      title: 'No Facebook Page to go live on',
      body: 'Onda goes live on Pages you manage. Create a Page (or ask to be made an admin), then connect again. To stream to your profile, paste a stream key instead.',
    },
    appKeys: {
      title: 'Facebook didn’t accept Onda’s app details',
      body: 'Check MAIN_VITE_FACEBOOK_APP_ID and MAIN_VITE_FACEBOOK_CLIENT_TOKEN in .env.local (no quotes or spaces), from the Meta app’s App settings › Basic and › Advanced, then restart Onda.',
    },
    deviceLoginOff: {
      title: 'Code sign-in is off in the Meta app',
      body: 'In the Meta App Dashboard, open Facebook Login › Settings and turn on “Login from Devices”, then try again.',
    },
    devicePermissions: {
      title: 'Facebook won’t allow Page access through code sign-in',
      body: 'Facebook refused the Page permissions for this kind of sign-in. Onda needs its sign-in server for Facebook (see TODO.md); until then, paste a stream key.',
    },
    timeout: {
      title: 'Sign-in timed out',
      body: 'Nothing was connected. Try again when you’re ready.',
    },
    channelRefused: {
      title: 'YouTube won’t open this account’s channel',
      body: 'Google signed you in, but YouTube refused to show the channel. This happens with accounts YouTube restricts: a work or school account whose admin turned YouTube off, a supervised (child) account, or a channel YouTube has suspended. Try another account, or the channel’s Brand Account.',
    },
    failed: {
      title: 'Couldn’t connect',
      body: `${by} didn’t accept the sign-in to ${name}. Check your connection and try again.`,
    },
  };
  return words[f];
}

/** What connecting does, per platform. */
const PITCH: Record<AccountPlatform, { title: string; body: string; another: string }> = {
  youtube: {
    title: 'Connect your YouTube channel',
    body: 'Sign in with Google and pick the channel. Onda then finds its stream key, chat and viewers. Onda never sees your password.',
    another: 'Another channel, from this Google account (a Brand Account) or another one',
  },
  facebook: {
    title: 'Connect Facebook',
    body: 'Sign in on Facebook with a short code, then pick the Page to go live on. Onda makes the live video for you, so there’s no key to copy. Onda never sees your password.',
    another: 'Another Facebook account (its Pages are added to the list)',
  },
};

/**
 * The platform accounts behind a destination: each connected one (with Disconnect), and
 * connecting another. YouTube: one channel per sign-in (Brand Accounts included). Facebook: a
 * person, whose Pages the destination then picks from.
 */
export function AccountConnect({
  platform,
  listed = true,
}: {
  platform: AccountPlatform;
  /** List the connected accounts here (false: they're shown elsewhere; only "connect another"). */
  listed?: boolean;
}) {
  const channels = useChannels(platform);
  const waiting = useAccountsStore((s) => s.connecting === platform);
  const refresh = useAccountsStore((s) => s.refresh);
  const connect = useAccountsStore((s) => s.connect);
  const cancel = useAccountsStore((s) => s.cancel);
  const notify = useUiStore((s) => s.notify);
  const name = PLATFORMS[platform].name;
  const pitch = PITCH[platform];

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const start = async (): Promise<void> => {
    const result = await connect(platform);
    if ('failure' in result && result.failure !== 'cancelled')
      notify({ tone: 'error', ...failureWords(platform, result.failure) });
  };

  if (waiting) {
    return platform === 'facebook' ? (
      <DeviceCode onCancel={cancel} />
    ) : (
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
        {listed && (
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
        )}
        <button
          type="button"
          onClick={() => void start()}
          className="flex items-center gap-1.5 self-start px-1 text-xs text-accent hover:underline"
          data-tip={pitch.another}
        >
          <Plus size={12} /> Connect another {name}{' '}
          {platform === 'facebook' ? 'account' : 'channel'}
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{pitch.title}</div>
        <div className="text-xs text-ink-3">{pitch.body}</div>
      </div>
      <Button size="sm" variant="primary" icon={LogIn} onClick={() => void start()}>
        Connect
      </Button>
    </div>
  );
}

/**
 * Facebook's sign-in code: Onda opened Facebook's page in the browser; the person types this
 * there (or opens the page again from here) and says yes. Onda notices by itself.
 */
function DeviceCode({ onCancel }: { onCancel: () => void }) {
  const code = useAccountsStore((s) => (s.code?.platform === 'facebook' ? s.code : null));
  const [copied, setCopied] = useState(false);
  const copy = (): void => {
    if (!code) return;
    void navigator.clipboard.writeText(code.userCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-accent/30 bg-accent/[0.07] px-3 py-3">
      <div className="flex items-start gap-2.5">
        <ExternalLink size={16} className="mt-0.5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium">Enter this code on Facebook</div>
          <div className="text-xs text-ink-3">
            Facebook’s page opened in your browser. Type the code there and allow Onda; Onda carries
            on by itself.
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {code ? (
        <div className="flex items-center gap-2">
          <span
            className="rounded-lg border border-line bg-bg px-3 py-1.5 font-mono text-lg font-semibold tracking-[0.2em] select-all"
            aria-label="Sign-in code"
          >
            {code.userCode}
          </span>
          <Button size="sm" variant="ghost" icon={copied ? Check : Copy} onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <a
            href={
              code.verificationUri.startsWith('http')
                ? code.verificationUri
                : `https://${code.verificationUri}`
            }
            target="_blank"
            rel="noreferrer"
            className="ml-auto text-xs text-accent hover:underline"
          >
            Open Facebook again
          </a>
        </div>
      ) : (
        <div className="text-xs text-ink-3">Asking Facebook for a code…</div>
      )}
    </div>
  );
}
