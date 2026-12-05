import { describe, expect, it, vi } from 'vitest';
import type { Logger } from '../../engine/logger';
import { Accounts, accountSecretName, type SecretsLike } from './accounts';
import { GOOGLE } from './google';
import type { LoopbackResult, OpenLoopback } from './loopback';

const quiet: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  child: () => quiet,
};

function memorySecrets(): SecretsLike & { all: Map<string, string> } {
  const all = new Map<string, string>();
  return {
    all,
    set: (n, v) => Promise.resolve(void all.set(n, v)),
    get: (n) => Promise.resolve(all.get(n) ?? null),
    delete: (n) => Promise.resolve(void all.delete(n)),
  };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Google as seen by Onda: token endpoint, channels list, revoke. */
function fakeGoogle(
  o: { scope?: string; refresh?: boolean; channels?: unknown[]; channelsRefused?: string } = {},
) {
  const calls: string[] = [];
  const fetchFn = vi.fn((input: string, init?: { body?: URLSearchParams }) => {
    const url = input;
    calls.push(url);
    if (url === GOOGLE.token) {
      const body = init?.body ?? new URLSearchParams();
      expect(body.get('code_verifier')).toMatch(/^[\w-]{43}$/);
      expect(body.get('client_secret')).toBe('secret');
      return Promise.resolve(
        json({
          access_token: 'at',
          ...(o.refresh === false ? {} : { refresh_token: 'rt' }),
          scope: o.scope ?? GOOGLE.scopes.join(' '),
        }),
      );
    }
    if (url.startsWith('https://www.googleapis.com/youtube/v3/channels')) {
      if (o.channelsRefused)
        return Promise.resolve(
          json({ error: { code: 403, errors: [{ reason: o.channelsRefused }] } }, 403),
        );
      return Promise.resolve(
        json({ items: o.channels ?? [{ id: 'UC1', snippet: { title: 'My Channel' } }] }),
      );
    }
    if (url === GOOGLE.revoke) return Promise.resolve(json({}));
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  return { fetchFn: fetchFn as unknown as typeof fetch, calls };
}

/** A loopback that answers as soon as the browser is "opened". */
function setup(answer: LoopbackResult, google = fakeGoogle()) {
  const secrets = memorySecrets();
  let settle: (r: LoopbackResult) => void = () => undefined;
  const openLoopback: OpenLoopback = () =>
    Promise.resolve({
      redirectUri: 'http://127.0.0.1:5000/callback',
      result: new Promise<LoopbackResult>((r) => (settle = r)),
      cancel: () => settle({ kind: 'cancelled' }),
    });
  const opened: string[] = [];
  const accounts = new Accounts({
    secrets,
    fetch: google.fetchFn,
    openLoopback,
    openBrowser: (url) => {
      opened.push(url);
      settle(answer);
      return Promise.resolve();
    },
    focusApp: () => undefined,
    log: quiet,
    google: { clientId: GOOGLE.clientId, clientSecret: 'secret' },
  });
  return { accounts, secrets, opened, calls: google.calls };
}

describe('Accounts.connect (YouTube)', () => {
  it('signs in, keeps the refresh token in the secret store and tells the page the name', async () => {
    const t = setup({ kind: 'code', code: 'c' });
    expect(await t.accounts.connect('youtube')).toEqual({
      ok: true,
      account: { id: 'UC1', name: 'My Channel' },
    });
    const url = new URL(t.opened[0] ?? '');
    expect(url.origin + url.pathname).toBe(GOOGLE.authorize);
    expect(url.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:5000/callback');
    expect(JSON.parse(t.secrets.all.get(accountSecretName('youtube')) ?? '')).toEqual([
      { refreshToken: 'rt', id: 'UC1', name: 'My Channel' },
    ]);
    expect(await t.accounts.status()).toEqual({
      youtube: [{ id: 'UC1', name: 'My Channel' }],
      facebook: [],
    });
  });

  it('keeps several channels; the same channel again replaces its sign-in', async () => {
    let channel = { id: 'UC1', snippet: { title: 'Personal' } };
    const google = fakeGoogle();
    const base = google.fetchFn;
    google.fetchFn = ((url: string, init?: RequestInit) =>
      url.startsWith('https://www.googleapis.com/youtube/v3/channels')
        ? Promise.resolve(json({ items: [channel] }))
        : base(url, init)) as typeof fetch;
    const t = setup({ kind: 'code', code: 'c' }, google);
    await t.accounts.connect('youtube');
    channel = { id: 'UC2', snippet: { title: 'Brand' } };
    await t.accounts.connect('youtube');
    channel = { id: 'UC1', snippet: { title: 'Personal (renamed)' } };
    await t.accounts.connect('youtube');
    expect(await t.accounts.status()).toEqual({
      youtube: [
        { id: 'UC2', name: 'Brand' },
        { id: 'UC1', name: 'Personal (renamed)' },
      ],
      facebook: [],
    });
  });

  it('reads a channel saved before several were possible', async () => {
    const t = setup({ kind: 'code', code: 'c' });
    t.secrets.all.set(
      accountSecretName('youtube'),
      JSON.stringify({ refreshToken: 'rt', id: 'UC9', name: 'Old' }),
    );
    expect(await t.accounts.status()).toEqual({
      youtube: [{ id: 'UC9', name: 'Old' }],
      facebook: [],
    });
  });

  it('reports a refusal or a cancel without calling Google', async () => {
    for (const [answer, reason] of [
      [{ kind: 'denied' }, 'denied'],
      [{ kind: 'cancelled' }, 'cancelled'],
      [{ kind: 'error', reason: 'timeout' }, 'timeout'],
      [{ kind: 'error', reason: 'server_error' }, 'failed'],
    ] as const) {
      const t = setup(answer);
      expect(await t.accounts.connect('youtube')).toEqual({ ok: false, reason });
      expect(t.calls).toEqual([]);
    }
  });

  it('gives back access that is short of what Onda needs', async () => {
    const t = setup({ kind: 'code', code: 'c' }, fakeGoogle({ scope: 'openid' }));
    expect(await t.accounts.connect('youtube')).toEqual({ ok: false, reason: 'scopes' });
    expect(t.calls).toContain(GOOGLE.revoke);
    expect(t.secrets.all.size).toBe(0);
  });

  it('says YouTube refused the channel (with its reason in the log), not "check your connection"', async () => {
    const t = setup({ kind: 'code', code: 'c' }, fakeGoogle({ channelsRefused: 'forbidden' }));
    expect(await t.accounts.connect('youtube')).toEqual({ ok: false, reason: 'channelRefused' });
    expect(t.secrets.all.size).toBe(0);
  });

  it('says so when the account has no channel', async () => {
    const t = setup({ kind: 'code', code: 'c' }, fakeGoogle({ channels: [] }));
    expect(await t.accounts.connect('youtube')).toEqual({ ok: false, reason: 'noChannel' });
    expect(t.secrets.all.size).toBe(0);
  });

  it('refuses without a client secret', async () => {
    const secrets = memorySecrets();
    const accounts = new Accounts({
      secrets,
      fetch: fakeGoogle().fetchFn,
      openLoopback: () => Promise.reject(new Error('not reached')),
      openBrowser: () => Promise.resolve(),
      focusApp: () => undefined,
      log: quiet,
      google: { clientId: 'id', clientSecret: undefined },
    });
    expect(await accounts.connect('youtube')).toEqual({ ok: false, reason: 'notConfigured' });
  });
});

describe('Accounts.disconnect', () => {
  it('revokes with Google and forgets the token', async () => {
    const t = setup({ kind: 'code', code: 'c' });
    await t.accounts.connect('youtube');
    await t.accounts.disconnect('youtube', 'UC1');
    expect(t.calls.at(-1)).toBe(GOOGLE.revoke);
    expect(await t.accounts.status()).toEqual({ youtube: [], facebook: [] });
    expect(t.secrets.all.size).toBe(0);
  });
});

describe('Accounts.accessToken', () => {
  function connected(tokenAnswer: () => Response) {
    const secrets = memorySecrets();
    secrets.all.set(
      accountSecretName('youtube'),
      JSON.stringify({ refreshToken: 'rt', id: 'UC1', name: 'Ch' }),
    );
    let calls = 0;
    let now = 1_000_000;
    const accounts = new Accounts({
      secrets,
      fetch: () => {
        calls++;
        return Promise.resolve(tokenAnswer());
      },
      openLoopback: () => Promise.reject(new Error('not used')),
      openBrowser: () => Promise.resolve(),
      focusApp: () => undefined,
      log: quiet,
      google: { clientId: 'id', clientSecret: 'secret' },
      now: () => now,
    });
    return { accounts, secrets, calls: () => calls, advance: (ms: number) => (now += ms) };
  }

  it('refreshes once and reuses the token until just before it runs out', async () => {
    const t = connected(() => json({ access_token: 'fresh', expires_in: 3600 }));
    expect(await t.accounts.accessToken('youtube')).toBe('fresh');
    expect(await t.accounts.accessToken('youtube')).toBe('fresh');
    expect(t.calls()).toBe(1);
    t.advance(3600_000 - 30_000);
    await t.accounts.accessToken('youtube');
    expect(t.calls()).toBe(2);
  });

  it('forgets an account Google no longer accepts, and says so', async () => {
    const t = connected(() => json({ error: 'invalid_grant' }, 400));
    let changes = 0;
    t.accounts.onChange(() => changes++);
    expect(await t.accounts.accessToken('youtube')).toBeNull();
    expect(t.secrets.all.size).toBe(0);
    expect(changes).toBe(1);
  });
});
