import type { Logger } from '../../engine/logger';
import type { Fetch } from '../accounts/google';
import {
  ACCOUNT_PLATFORMS,
  type AccountPlatform,
  type AccountStatus,
  type ChatEvent,
  type ChatSendResult,
} from '../ipcContract';
import { realSchedule, type ChatProvider, type ProviderDeps } from './provider';
import { YouTubeChat } from './youtubeChat';
import { FacebookChat, type FacebookChatDeps } from './facebookChat';

/**
 * A platform's chat provider. A new platform = an entry here (and in ACCOUNT_PLATFORMS); a
 * platform without one has no chat in Onda. Facebook's follows the Page live videos Onda is
 * streaming to (its "channel" is just the signed-in person).
 */
const PROVIDERS: Partial<
  Record<AccountPlatform, (d: ProviderDeps, hub: ChatHubDeps) => ChatProvider | null>
> = {
  youtube: (d) => new YouTubeChat(d),
  facebook: (d, hub) => (hub.facebook ? new FacebookChat({ ...d, ...hub.facebook }) : null),
};

/** What the hub needs from Accounts. */
export interface AccountsLike {
  status(): Promise<AccountStatus>;
  accessToken(p: AccountPlatform, channelId?: string): Promise<string | null>;
  dropAccess(p: AccountPlatform, channelId?: string): void;
  onChange(fn: () => void): () => void;
}

export interface ChatHubDeps {
  accounts: AccountsLike;
  /** The connected channel the first of these destinations' keys opens, or null. */
  channelFor: (p: AccountPlatform, destinationIds: string[]) => Promise<string | null>;
  fetch: Fetch;
  /** Sends an event to the studio page. */
  post: (e: ChatEvent) => void;
  log: Logger;
  schedule?: ProviderDeps['schedule'];
  /** Facebook: the Page live videos being streamed, and Page tokens (none: no Facebook chat). */
  facebook?: Pick<FacebookChatDeps, 'videos' | 'pageToken'>;
}

/**
 * Every platform's chat in one feed: per platform, the channel the stream key of a turned-on
 * destination belongs to (else the first connected). Chat is only followed while the page
 * watches (the Chat panel is showing), because each platform's API allowance is limited; it
 * follows accounts as they are connected and disconnected.
 */
export class ChatHub {
  private watching = false;
  private destinations: string[] = [];
  private providers = new Map<AccountPlatform, { channelId: string; provider: ChatProvider }>();
  private syncing: Promise<void> = Promise.resolve();

  constructor(private readonly d: ChatHubDeps) {
    d.accounts.onChange(() => void this.sync());
  }

  /** Follow (or stop); `destinations`: the turned-on destinations, whose keys pick the channel. */
  watch(on: boolean, destinations: string[] = []): Promise<void> {
    this.watching = on;
    this.destinations = destinations;
    return this.sync();
  }

  /** Send to every live chat; a platform that fails (or can't be reached) answers false. */
  async send(text: string): Promise<ChatSendResult> {
    const sent = await Promise.all(
      [...this.providers].map(async ([p, { provider }]) => {
        const ok = await provider.send(text).catch((err: unknown) => {
          this.d.log.warn('chat send failed', {
            platform: p,
            reason: err instanceof Error ? err.message : 'unknown',
          });
          return false;
        });
        return [p, ok] as const;
      }),
    );
    return Object.fromEntries(sent);
  }

  /** Start a provider for each connected account while watching; stop the rest. One at a time. */
  private sync(): Promise<void> {
    this.syncing = this.syncing
      .then(async () => {
        const connected = this.watching ? await this.d.accounts.status() : null;
        for (const p of ACCOUNT_PLATFORMS) {
          const make = PROVIDERS[p];
          if (!make) continue;
          const channels = connected?.[p] ?? [];
          let want: string | null = null;
          if (channels.length) {
            const fromKey = await this.d.channelFor(p, this.destinations).catch(() => null);
            want = channels.find((c) => c.id === fromKey)?.id ?? channels[0]?.id ?? null;
          }
          const has = this.providers.get(p);
          if (has && has.channelId !== want) {
            has.provider.stop();
            this.providers.delete(p);
          }
          if (want && !this.providers.has(p)) {
            const provider = make(this.depsFor(p, want), this.d);
            if (!provider) continue;
            this.providers.set(p, { channelId: want, provider });
            provider.start();
          }
        }
      })
      .catch((err: unknown) =>
        this.d.log.warn('chat sync failed', { reason: err instanceof Error ? err.message : '' }),
      );
    return this.syncing;
  }

  private depsFor(p: AccountPlatform, channelId: string): ProviderDeps {
    return {
      fetch: this.d.fetch,
      token: () => this.d.accounts.accessToken(p, channelId),
      dropToken: () => this.d.accounts.dropAccess(p, channelId),
      emit: this.d.post,
      schedule: this.d.schedule ?? realSchedule,
      log: this.d.log,
    };
  }
}
