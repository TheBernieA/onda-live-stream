import { z } from 'zod';
import { YouTubeError } from '../youtube/client';
import type { Logger } from '../../engine/logger';
import type {
  AccountPlatform,
  AccountStatus,
  ConnectedAccount,
  ConnectResult,
} from '../ipcContract';
import {
  exchangeCode,
  GOOGLE,
  refreshAccess,
  revoke,
  RevokedError,
  youtubeChannel,
  type Fetch,
} from './google';
import type { Loopback, OpenLoopback } from './loopback';
import type { FacebookAccounts } from '../facebook/accounts';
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
  /** Facebook sign-in (its own flow and Pages); absent: not offered. */
  facebook?: FacebookAccounts;
  /** How long to wait for the browser (default 5 minutes). */
  timeoutMs?: number;
  now?: () => number;
}

/** A connected channel as saved (encrypted, in the secret store). */
const SavedSchema = z.object({ refreshToken: z.string().min(1), id: z.string(), name: z.string() });
type Saved = z.infer<typeof SavedSchema>;
/** Every connected channel of a platform; one Google account can hold several (Brand Accounts). */
const SavedListSchema = z.array(SavedSchema);

export const accountSecretName = (p: AccountPlatform): string => `account:${p}`;

/**
 * Platform accounts: connect (sign in in the browser), see who is connected, disconnect. Each
 * sign-in connects one channel (Google asks which, Brand Accounts included); several can be
 * connected. Tokens stay here, in main: the page only learns a channel's id and name.
 */
export class Accounts {
  private pending: Loopback | null = null;
  /** Access tokens in memory only (they last about an hour); refreshed from the saved token. */
  private access = new Map<string, { token: string; until: number }>();
  /** Saving is read-modify-write of one secret: one change at a time. */
  private writing: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();

  constructor(private readonly d: AccountsDeps) {
    d.facebook?.onChange(() => this.changed());
  }

  async connect(platform: AccountPlatform): Promise<ConnectResult> {
    // Each platform has its own sign-in: Facebook's is Login for Devices (no secret in Onda).
    if (platform === 'facebook')
      return this.d.facebook?.connect() ?? { ok: false, reason: 'notConfigured' };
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
      // The same channel connected again replaces its old sign-in (which Google then retires).
      await this.edit(platform, (list) => [...list.filter((a) => a.id !== channel.id), saved]);
      this.remember(platform, channel.id, tokens.access_token, tokens.expires_in);
      this.changed();
      return { ok: true, account: channel };
    } catch (err) {
      // Messages carry status codes and Google's error names, never a token.
      this.d.log.warn('sign-in failed', {
        platform,
        reason:
          err instanceof YouTubeError
            ? `channel lookup: ${err.status} ${err.reason}`
            : err instanceof Error
              ? err.message
              : 'unknown',
      });
      // Google said yes, YouTube won't show the account's channel: the account's doing.
      if (err instanceof YouTubeError && err.status === 403)
        return { ok: false, reason: 'channelRefused' };
      return { ok: false, reason: 'failed' };
    }
  }

  /** Stop waiting for the browser. */
  cancel(): void {
    this.pending?.cancel();
    this.pending = null;
    this.d.facebook?.cancel();
  }

  async status(): Promise<AccountStatus> {
    return { youtube: await this.channels('youtube'), facebook: await this.channels('facebook') };
  }

  /** The platform's connected channels (Facebook: the people signed in), oldest first. */
  async channels(platform: AccountPlatform): Promise<ConnectedAccount[]> {
    if (platform === 'facebook') return (await this.d.facebook?.people()) ?? [];
    return (await this.saved(platform)).map(({ id, name }) => ({ id, name }));
  }

  async disconnect(platform: AccountPlatform, channelId: string): Promise<void> {
    if (platform === 'facebook') return this.d.facebook?.disconnect(channelId);
    const saved = (await this.saved(platform)).find((a) => a.id === channelId);
    if (saved) await revoke(this.d.fetch, saved.refreshToken);
    await this.forget(platform, channelId);
  }

  /** Called when an account is connected, disconnected or dropped by the platform. */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * An access token for one channel's API calls (main only; never sent to a page), or null when
   * that channel isn't connected. No channel named: the first connected. A channel the platform
   * no longer accepts is forgotten.
   */
  async accessToken(platform: AccountPlatform, channelId?: string): Promise<string | null> {
    // Facebook's tokens are per Page (FacebookAccounts.pageToken), not per account.
    if (platform === 'facebook') return null;
    const list = await this.saved(platform);
    const saved = channelId === undefined ? list[0] : list.find((a) => a.id === channelId);
    if (!saved) return null;
    const now = (this.d.now ?? Date.now)();
    const cached = this.access.get(accessKey(platform, saved.id));
    if (cached && cached.until > now) return cached.token;
    const { clientId, clientSecret } = this.d.google;
    if (!clientSecret) return null;
    try {
      const t = await refreshAccess(this.d.fetch, {
        clientId,
        clientSecret,
        refreshToken: saved.refreshToken,
      });
      this.remember(platform, saved.id, t.access_token, t.expires_in);
      return t.access_token;
    } catch (err) {
      if (!(err instanceof RevokedError)) throw err;
      this.d.log.warn('account no longer accepted; disconnected', { platform });
      await this.forget(platform, saved.id);
      return null;
    }
  }

  /** The API said the token isn't good (401): the next call refreshes it. */
  dropAccess(platform: AccountPlatform, channelId?: string): void {
    if (channelId !== undefined) this.access.delete(accessKey(platform, channelId));
    else
      for (const k of [...this.access.keys()])
        if (k.startsWith(`${platform}:`)) this.access.delete(k);
  }

  private remember(
    platform: AccountPlatform,
    channelId: string,
    token: string,
    expiresIn = 3600,
  ): void {
    // A minute early, so a call never starts with a token about to run out.
    const until = (this.d.now ?? Date.now)() + Math.max(0, expiresIn - 60) * 1000;
    this.access.set(accessKey(platform, channelId), { token, until });
  }

  private async forget(platform: AccountPlatform, channelId: string): Promise<void> {
    this.access.delete(accessKey(platform, channelId));
    await this.edit(platform, (list) => list.filter((a) => a.id !== channelId));
    this.changed();
  }

  private changed(): void {
    for (const fn of this.listeners) fn();
  }

  /** Change the saved list (one change at a time; an empty list deletes the secret). */
  private edit(platform: AccountPlatform, fn: (list: Saved[]) => Saved[]): Promise<void> {
    const run = this.writing
      .catch(() => undefined)
      .then(async () => {
        const next = fn(await this.saved(platform));
        if (next.length)
          await this.d.secrets.set(accountSecretName(platform), JSON.stringify(next));
        else await this.d.secrets.delete(accountSecretName(platform));
      });
    this.writing = run;
    return run;
  }

  /** The saved channels; one saved before several were possible reads as a list of one. */
  private async saved(platform: AccountPlatform): Promise<Saved[]> {
    const raw = await this.d.secrets.get(accountSecretName(platform));
    if (!raw) return [];
    try {
      const value = JSON.parse(raw) as unknown;
      const list = SavedListSchema.safeParse(value);
      if (list.success) return list.data;
      const one = SavedSchema.safeParse(value);
      return one.success ? [one.data] : [];
    } catch {
      return [];
    }
  }
}

const accessKey = (platform: AccountPlatform, channelId: string): string =>
  `${platform}:${channelId}`;
