import { z } from 'zod';
import type { Logger } from '../../engine/logger';
import type {
  AccountPlatform,
  AccountStatus,
  ConnectedAccount,
  ConnectResult,
} from '../ipcContract';
import { exchangeCode, GOOGLE, revoke, youtubeChannel, type Fetch } from './google';
import type { Loopback, OpenLoopback } from './loopback';
import { authorizeUrl, grantedAll, newPkce } from './oauth';

/** What Accounts needs from the secret store (SecretStore in the app, a map in tests). */
export interface SecretsLike {
  set(name: string, value: string): Promise<void>;
  get(name: string): Promise<string | null>;
  delete(name: string): Promise<void>;
}

export interface AccountsDeps {
  secrets: SecretsLike;
  fetch: Fetch;
  openLoopback: OpenLoopback;
  /** Opens the sign-in page in the system browser. */
  openBrowser: (url: string) => Promise<void>;
  /** Brings Onda back to the front once the browser has answered. */
  focusApp: () => void;
  log: Logger;
  google: { clientId: string; clientSecret: string | undefined };
  /** How long to wait for the browser (default 5 minutes). */
  timeoutMs?: number;
}

/** A connected account as saved (encrypted, in the secret store). */
const SavedSchema = z.object({ refreshToken: z.string().min(1), id: z.string(), name: z.string() });
type Saved = z.infer<typeof SavedSchema>;

export const accountSecretName = (p: AccountPlatform): string => `account:${p}`;

/**
 * Platform accounts: connect (sign in in the browser), see who is connected, disconnect. Tokens
 * stay here, in main: the page only ever learns a channel's name.
 */
export class Accounts {
  private pending: Loopback | null = null;

  constructor(private readonly d: AccountsDeps) {}

  async connect(platform: AccountPlatform): Promise<ConnectResult> {
    // Only YouTube so far (ACCOUNT_PLATFORMS); each platform gets its own provider module.
    const { clientId, clientSecret } = this.d.google;
    if (!clientSecret) return { ok: false, reason: 'notConfigured' };

    // A new sign-in replaces one still waiting (its caller hears "cancelled").
    this.pending?.cancel();
    const pkce = newPkce();
    const loop = await this.d.openLoopback(pkce.state, this.d.timeoutMs ?? 5 * 60_000);
    this.pending = loop;
    try {
      await this.d.openBrowser(
        authorizeUrl(GOOGLE.authorize, {
          clientId,
          redirectUri: loop.redirectUri,
          scopes: GOOGLE.scopes,
          pkce,
          extra: GOOGLE.extra,
        }),
      );
    } catch {
      loop.cancel();
      return { ok: false, reason: 'failed' };
    }

    const answer = await loop.result;
    if (this.pending === loop) this.pending = null;
    if (answer.kind === 'cancelled') return { ok: false, reason: 'cancelled' };
    this.d.focusApp();
    if (answer.kind === 'denied') return { ok: false, reason: 'denied' };
    if (answer.kind === 'error') {
      if (answer.reason === 'timeout') return { ok: false, reason: 'timeout' };
      this.d.log.warn('sign-in failed', { platform, reason: answer.reason });
      return { ok: false, reason: 'failed' };
    }

    try {
      const tokens = await exchangeCode(this.d.fetch, {
        clientId,
        clientSecret,
        code: answer.code,
        verifier: pkce.verifier,
        redirectUri: loop.redirectUri,
      });
      const fail = async (reason: 'scopes' | 'noChannel' | 'failed'): Promise<ConnectResult> => {
        await revoke(this.d.fetch, tokens.refresh_token ?? tokens.access_token);
        return { ok: false, reason };
      };
      if (!grantedAll(tokens.scope, GOOGLE.scopes)) return await fail('scopes');
      if (!tokens.refresh_token) {
        this.d.log.warn('sign-in gave no refresh token', { platform });
        return await fail('failed');
      }
      const channel = await youtubeChannel(this.d.fetch, tokens.access_token);
      if (!channel) return await fail('noChannel');

      const saved: Saved = { refreshToken: tokens.refresh_token, ...channel };
      await this.d.secrets.set(accountSecretName(platform), JSON.stringify(saved));
      return { ok: true, account: { name: channel.name } };
    } catch (err) {
      // Messages carry status codes and Google's error names, never a token.
      this.d.log.warn('sign-in failed', {
        platform,
        reason: err instanceof Error ? err.message : 'unknown',
      });
      return { ok: false, reason: 'failed' };
    }
  }

  /** Stop waiting for the browser. */
  cancel(): void {
    this.pending?.cancel();
    this.pending = null;
  }

  async status(): Promise<AccountStatus> {
    return { youtube: await this.account('youtube') };
  }

  async disconnect(platform: AccountPlatform): Promise<void> {
    const saved = await this.saved(platform);
    if (saved) await revoke(this.d.fetch, saved.refreshToken);
    await this.d.secrets.delete(accountSecretName(platform));
  }

  private async account(platform: AccountPlatform): Promise<ConnectedAccount | null> {
    const saved = await this.saved(platform);
    return saved ? { name: saved.name } : null;
  }

  private async saved(platform: AccountPlatform): Promise<Saved | null> {
    const raw = await this.d.secrets.get(accountSecretName(platform));
    if (!raw) return null;
    try {
      return SavedSchema.parse(JSON.parse(raw));
    } catch {
      return null;
    }
  }
}
