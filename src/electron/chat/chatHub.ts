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

/** A platform's chat provider. A new platform = an entry here (and in ACCOUNT_PLATFORMS). */
const PROVIDERS: Record<AccountPlatform, (d: ProviderDeps) => ChatProvider> = {
  youtube: (d) => new YouTubeChat(d),
};

/** What the hub needs from Accounts. */
export interface AccountsLike {
  status(): Promise<AccountStatus>;
  accessToken(p: AccountPlatform): Promise<string | null>;
  dropAccess(p: AccountPlatform): void;
  onChange(fn: () => void): () => void;
}

export interface ChatHubDeps {
  accounts: AccountsLike;
  fetch: Fetch;
  /** Sends an event to the studio page. */
  post: (e: ChatEvent) => void;
  log: Logger;
  schedule?: ProviderDeps['schedule'];
}

/**
 * Every connected account's chat in one feed. Chat is only followed while the page watches
 * (the Chat panel is showing), because each platform's API allowance is limited; it follows
 * accounts as they are connected and disconnected.
 */
export class ChatHub {
  private watching = false;
  private providers = new Map<AccountPlatform, ChatProvider>();
  private syncing: Promise<void> = Promise.resolve();

  constructor(private readonly d: ChatHubDeps) {
    d.accounts.onChange(() => void this.sync());
  }

  watch(on: boolean): Promise<void> {
    this.watching = on;
    return this.sync();
  }

  /** Send to every live chat; a platform that fails (or can't be reached) answers false. */
  async send(text: string): Promise<ChatSendResult> {
    const sent = await Promise.all(
      [...this.providers].map(async ([p, provider]) => {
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
          const want = connected?.[p] != null;
          const has = this.providers.get(p);
          if (want && !has) {
            const provider = PROVIDERS[p](this.depsFor(p));
            this.providers.set(p, provider);
            provider.start();
          } else if (!want && has) {
            has.stop();
            this.providers.delete(p);
          }
        }
      })
      .catch((err: unknown) =>
        this.d.log.warn('chat sync failed', { reason: err instanceof Error ? err.message : '' }),
      );
    return this.syncing;
  }

  private depsFor(p: AccountPlatform): ProviderDeps {
    return {
      fetch: this.d.fetch,
      token: () => this.d.accounts.accessToken(p),
      dropToken: () => this.d.accounts.dropAccess(p),
      emit: this.d.post,
      schedule: this.d.schedule ?? realSchedule,
      log: this.d.log,
    };
  }
}
