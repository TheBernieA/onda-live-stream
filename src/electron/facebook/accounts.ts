import { z } from 'zod';
import type { Logger } from '../../engine/logger';
import type { AccountCode, ConnectedAccount, ConnectResult, FacebookPage } from '../ipcContract';
import {
  DeviceLoginRefused,
  pollDeviceLogin,
  startDeviceLogin,
  type FacebookApp,
} from './deviceLogin';
import { GRAPH_API, GraphError, type Fetch } from './graph';
import { grantedPermissions, listPages, whoAmI, type Page } from './pages';

/**
 * Facebook accounts: sign in (Login for Devices), the Pages each signed-in person can go live
 * on, and their tokens, which stay here in main. The page learns people's and Pages' ids and
 * names, never a token. A sign-in lasts about 60 days; when Facebook stops accepting it, the
 * person is disconnected and the page is told.
 */

/** What Onda needs: to list the person's Pages and go live on them. */
export const FACEBOOK_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
] as const;

/**
 * Asked for too, but not needed to connect: setting the live video's thumbnail (Facebook's
 * video thumbnails need these). Turned off on Facebook's page, everything else still works.
 */
export const FACEBOOK_OPTIONAL_SCOPES = [
  'pages_manage_engagement',
  'pages_read_user_content',
] as const;

export interface SecretsLike {
  set(name: string, value: string): Promise<void>;
  get(name: string): Promise<string | null>;
  delete(name: string): Promise<void>;
}

export interface FacebookAccountsDeps {
  secrets: SecretsLike;
  fetch: Fetch;
  /** The app's ID and client token (null: this build has none; sign-in isn't offered). */
  app: FacebookApp | null;
  openBrowser: (url: string) => Promise<void>;
  /** The code to type, while a sign-in waits for it (null when it stops). */
  onCode: (c: AccountCode | null) => void;
  log: Logger;
  now?: () => number;
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
}

const SECRET = 'account:facebook';

const PersonSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  token: z.string().min(1),
  /** When Facebook stops accepting the token (ms), if it said. */
  expiresAt: z.number().nullable(),
});
type Person = z.infer<typeof PersonSchema>;

/** Pages are read again after this long (a Page added or removed on Facebook shows up). */
const PAGES_FRESH_MS = 5 * 60_000;

const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        resolve();
      },
      { once: true },
    );
  });

export class FacebookAccounts {
  private pending: AbortController | null = null;
  private pagesCache = new Map<string, { at: number; pages: Page[] }>();
  private writing: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();

  constructor(private readonly d: FacebookAccountsDeps) {}

  private now(): number {
    return (this.d.now ?? Date.now)();
  }

  /**
   * Sign in: Facebook gives a code, the page shows it (and the browser opens on Facebook's
   * page for it), and Onda waits until the person says yes, says no, or the code runs out.
   */
  async connect(): Promise<ConnectResult> {
    const app = this.d.app;
    if (!app) return { ok: false, reason: 'notConfigured' };
    this.cancel();
    const abort = new AbortController();
    this.pending = abort;
    const wait = this.d.wait ?? sleep;
    // Read afresh after every await: Cancel can come while Onda waits on Facebook.
    const stopped = (): boolean => abort.signal.aborted;
    try {
      const code = await startDeviceLogin(this.d.fetch, app, [
        ...FACEBOOK_SCOPES,
        ...FACEBOOK_OPTIONAL_SCOPES,
      ]);
      const until = this.now() + code.expiresIn * 1000;
      this.d.onCode({
        platform: 'facebook',
        userCode: code.userCode,
        verificationUri: code.verificationUri,
        expiresAt: until,
      });
      await this.d.openBrowser(code.verificationUri).catch(() => undefined);
      let interval = Math.max(2, code.interval) * 1000;
      let odd = 0;
      for (;;) {
        await wait(interval, abort.signal);
        if (stopped()) return { ok: false, reason: 'cancelled' };
        if (this.now() > until) return { ok: false, reason: 'timeout' };
        const poll = await pollDeviceLogin(this.d.fetch, app, code.code);
        if (stopped()) return { ok: false, reason: 'cancelled' };
        if (poll.kind === 'pending') continue;
        if (poll.kind === 'slowDown') {
          interval += 5000;
          continue;
        }
        if (poll.kind === 'expired') return { ok: false, reason: 'timeout' };
        if (poll.kind === 'error') {
          // One odd answer (a blip at Facebook) doesn't end a sign-in; three in a row do.
          this.d.log.warn('facebook sign-in check failed', {
            reason: poll.reason,
            oddAnswers: ++odd,
          });
          if (odd >= 3) return { ok: false, reason: 'failed' };
          continue;
        }
        odd = 0;
        return await this.finish(poll.token, poll.expiresIn);
      }
    } catch (err) {
      if (err instanceof DeviceLoginRefused) {
        // Facebook's own reason, so whoever set up the Meta app can fix it (no token in it).
        this.d.log.warn('facebook refused to start sign-in', {
          status: err.status,
          code: err.code,
          subcode: err.subcode,
          kind: err.kind,
          said: err.said,
        });
        if (err.kind !== 'other') return { ok: false, reason: err.kind };
      } else
        this.d.log.warn('facebook sign-in failed', {
          reason: err instanceof Error ? err.message : 'unknown',
        });
      return { ok: false, reason: 'failed' };
    } finally {
      if (this.pending === abort) {
        this.pending = null;
        this.d.onCode(null);
      }
    }
  }

  /** The person said yes: check what they granted and that they have a Page, then keep it. */
  private async finish(token: string, expiresIn: number | null): Promise<ConnectResult> {
    const granted = await grantedPermissions(this.d.fetch, token);
    if (!FACEBOOK_SCOPES.every((s) => granted.has(s))) {
      await this.revoke(token);
      return { ok: false, reason: 'scopes' };
    }
    const me = await whoAmI(this.d.fetch, token);
    const pages = await listPages(this.d.fetch, token);
    if (!pages.length) {
      await this.revoke(token);
      return { ok: false, reason: 'noPages' };
    }
    const person: Person = {
      id: me.id,
      name: me.name,
      token,
      expiresAt: expiresIn ? this.now() + expiresIn * 1000 : null,
    };
    // The same person signing in again replaces their old sign-in.
    await this.edit((list) => [...list.filter((p) => p.id !== me.id), person]);
    this.pagesCache.set(me.id, { at: this.now(), pages });
    this.changed();
    return { ok: true, account: { id: me.id, name: me.name } };
  }

  cancel(): void {
    this.pending?.abort();
    this.pending = null;
  }

  /** Who is signed in (ids and names only). */
  async people(): Promise<ConnectedAccount[]> {
    return (await this.saved()).map(({ id, name }) => ({ id, name }));
  }

  /** Every Page the signed-in people can go live on (ids and names only). */
  async pages(): Promise<FacebookPage[]> {
    const out: FacebookPage[] = [];
    for (const person of await this.saved()) {
      for (const p of await this.pagesOf(person))
        if (!out.some((x) => x.id === p.id))
          out.push({ id: p.id, name: p.name, personId: person.id });
    }
    return out;
  }

  /** A Page's own token (main only), or null when no signed-in person manages it any more. */
  async pageToken(pageId: string): Promise<string | null> {
    for (const person of await this.saved()) {
      const found = (await this.pagesOf(person)).find((p) => p.id === pageId);
      if (found) return found.token;
    }
    return null;
  }

  async disconnect(personId: string): Promise<void> {
    const person = (await this.saved()).find((p) => p.id === personId);
    if (person) await this.revoke(person.token);
    await this.forget(personId);
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** A person's Pages, read again when stale; a sign-in Facebook no longer takes is forgotten. */
  private async pagesOf(person: Person): Promise<Page[]> {
    const cached = this.pagesCache.get(person.id);
    if (cached && this.now() - cached.at < PAGES_FRESH_MS) return cached.pages;
    try {
      const pages = await listPages(this.d.fetch, person.token);
      this.pagesCache.set(person.id, { at: this.now(), pages });
      return pages;
    } catch (err) {
      if (err instanceof GraphError && err.tokenGone) {
        this.d.log.warn('facebook sign-in no longer accepted; disconnected');
        await this.forget(person.id);
        return [];
      }
      // Offline or Facebook busy: the last known Pages, if any.
      if (cached) return cached.pages;
      throw err;
    }
  }

  /** Take Onda off the person's Facebook (all its permissions); a failure only means offline. */
  private async revoke(token: string): Promise<void> {
    try {
      await this.d.fetch(`${GRAPH_API}/me/permissions`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      /* the token still runs out by itself */
    }
  }

  private async forget(personId: string): Promise<void> {
    this.pagesCache.delete(personId);
    await this.edit((list) => list.filter((p) => p.id !== personId));
    this.changed();
  }

  private changed(): void {
    for (const fn of this.listeners) fn();
  }

  private edit(fn: (list: Person[]) => Person[]): Promise<void> {
    const run = this.writing
      .catch(() => undefined)
      .then(async () => {
        const next = fn(await this.saved());
        if (next.length) await this.d.secrets.set(SECRET, JSON.stringify(next));
        else await this.d.secrets.delete(SECRET);
      });
    this.writing = run;
    return run;
  }

  /** The signed-in people; one whose token has run out is left out (and forgotten). */
  private async saved(): Promise<Person[]> {
    const raw = await this.d.secrets.get(SECRET);
    if (!raw) return [];
    let list: Person[];
    try {
      const parsed = z.array(PersonSchema).safeParse(JSON.parse(raw));
      list = parsed.success ? parsed.data : [];
    } catch {
      return [];
    }
    const now = this.now();
    const live = list.filter((p) => p.expiresAt === null || p.expiresAt > now);
    if (live.length !== list.length) {
      this.d.log.info('facebook sign-in ran out; disconnected');
      void this.edit((l) => l.filter((p) => p.expiresAt === null || p.expiresAt > now)).then(() =>
        this.changed(),
      );
    }
    return live;
  }
}
