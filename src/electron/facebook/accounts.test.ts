import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import type { AccountCode } from '../ipcContract';
import { FacebookAccounts, FACEBOOK_OPTIONAL_SCOPES, FACEBOOK_SCOPES } from './accounts';
import { GRAPH_API } from './graph';

const TOKEN = 'EAAG-user-token-1234567890';
const lines: string[] = [];
const log = {
  info: (m: string, d?: unknown) => lines.push(`${m} ${JSON.stringify(d ?? {})}`),
  warn: (m: string, d?: unknown) => lines.push(`${m} ${JSON.stringify(d ?? {})}`),
} as unknown as Logger;

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const pending: Reply = { status: 400, body: { error: { code: 31, error_subcode: 1349174 } } };

interface Options {
  /** Answers to device/login_status, in order (the last repeats). */
  polls?: Reply[];
  granted?: string[];
  pages?: { id: string; name: string; access_token: string }[];
  /** Advance the clock this much per wait (ms). */
  step?: number;
}

function setup(o: Options = {}) {
  const store = new Map<string, string>();
  const calls: { url: string; method: string; body: string; auth: string | null }[] = [];
  const codes: (AccountCode | null)[] = [];
  const opened: string[] = [];
  let now = 1_000_000;
  let polls = 0;
  const reply = (url: string, method: string): Reply => {
    const path = url.slice(GRAPH_API.length);
    if (path === '/device/login')
      return ok({
        code: 'DEVICE-CODE',
        user_code: 'ABC123',
        verification_uri: 'https://www.facebook.com/device',
        expires_in: 420,
        interval: 5,
      });
    if (path === '/device/login_status') {
      const list = o.polls ?? [ok({ access_token: TOKEN, expires_in: 5_184_000 })];
      return list[Math.min(polls++, list.length - 1)] ?? pending;
    }
    if (path === '/me/permissions' && method === 'DELETE') return ok({ success: true });
    if (path === '/me/permissions')
      return ok({
        data: (o.granted ?? [...FACEBOOK_SCOPES]).map((permission) => ({
          permission,
          status: 'granted',
        })),
      });
    if (path === '/me?fields=id,name') return ok({ id: 'person-1', name: 'Ama Mensah' });
    if (path.startsWith('/me/accounts'))
      return ok({
        data: (o.pages ?? [{ id: 'page-1', name: 'Grace Church', access_token: 'page-token' }]).map(
          (p) => ({ ...p, tasks: ['CREATE_CONTENT'] }),
        ),
      });
    return { status: 404, body: {} };
  };
  const fb = new FacebookAccounts({
    secrets: {
      get: (n) => Promise.resolve(store.get(n) ?? null),
      set: (n, v) => Promise.resolve(void store.set(n, v)),
      delete: (n) => Promise.resolve(void store.delete(n)),
    },
    fetch: (url, init) => {
      const method = init?.method ?? 'GET';
      calls.push({
        url,
        method,
        body: typeof init?.body === 'string' ? init.body : '',
        auth: new Headers(init?.headers).get('Authorization'),
      });
      const r = reply(url, method);
      return Promise.resolve(new Response(JSON.stringify(r.body), { status: r.status }));
    },
    app: { appId: '1234', clientToken: 'client-token' },
    openBrowser: (url) => Promise.resolve(void opened.push(url)),
    onCode: (c) => codes.push(c),
    log,
    now: () => now,
    wait: (ms, signal) => {
      now += o.step ?? ms;
      return signal.aborted ? Promise.resolve() : Promise.resolve();
    },
  });
  return { fb, store, calls, codes, opened, advance: (ms: number) => (now += ms) };
}

describe('FacebookAccounts sign-in (Login for Devices)', () => {
  it('shows the code, waits for a yes, and keeps the person with their Pages', async () => {
    const { fb, store, calls, codes, opened } = setup({
      polls: [pending, pending, ok({ access_token: TOKEN, expires_in: 5_184_000 })],
    });
    const r = await fb.connect();
    expect(r).toEqual({ ok: true, account: { id: 'person-1', name: 'Ama Mensah' } });
    // The code reached the page, then was cleared; the browser opened on Facebook's page.
    expect(codes[0]).toMatchObject({ platform: 'facebook', userCode: 'ABC123' });
    expect(codes.at(-1)).toBeNull();
    expect(opened).toEqual(['https://www.facebook.com/device']);
    // Asked with the app's ID|client token and the permissions, never an App Secret.
    const start = new URLSearchParams(calls[0]?.body);
    expect(start.get('access_token')).toBe('1234|client-token');
    expect(start.get('scope')).toBe([...FACEBOOK_SCOPES, ...FACEBOOK_OPTIONAL_SCOPES].join(','));
    expect(calls.some((c) => /client_secret/.test(c.url + c.body))).toBe(false);
    // Graph calls carry the token in the header, not the address.
    expect(
      calls.filter((c) => c.url.includes('/me')).every((c) => c.auth === `Bearer ${TOKEN}`),
    ).toBe(true);
    expect(calls.every((c) => !c.url.includes(TOKEN))).toBe(true);
    expect(await fb.people()).toEqual([{ id: 'person-1', name: 'Ama Mensah' }]);
    expect(await fb.pages()).toEqual([
      { id: 'page-1', name: 'Grace Church', personId: 'person-1' },
    ]);
    expect(await fb.pageToken('page-1')).toBe('page-token');
    expect(store.get('account:facebook')).toContain(TOKEN);
    expect(lines.join('\n')).not.toContain(TOKEN);
  });

  it('asks less often when Facebook says it is asked too fast', async () => {
    const waits: number[] = [];
    const { fb } = setup({
      polls: [
        { status: 400, body: { error: { error_subcode: 1349172 } } },
        ok({ access_token: TOKEN }),
      ],
    });
    // Record the waits through the clock: the second wait is longer.
    const original = (
      fb as unknown as { d: { wait: (ms: number, s: AbortSignal) => Promise<void> } }
    ).d;
    const inner = original.wait;
    original.wait = (ms, s) => {
      waits.push(ms);
      return inner(ms, s);
    };
    expect((await fb.connect()).ok).toBe(true);
    expect(waits).toEqual([5000, 10_000]);
  });

  it('a code that runs out stops with a timeout', async () => {
    const { fb } = setup({ polls: [pending], step: 60_000 });
    expect(await fb.connect()).toEqual({ ok: false, reason: 'timeout' });
    expect(await fb.people()).toEqual([]);
  });

  it('Facebook saying the code expired is a timeout too', async () => {
    const { fb } = setup({ polls: [{ status: 400, body: { error: { error_subcode: 1349152 } } }] });
    expect(await fb.connect()).toEqual({ ok: false, reason: 'timeout' });
  });

  it('cancel stops waiting', async () => {
    const { fb } = setup({ polls: [pending] });
    const done = fb.connect();
    fb.cancel();
    expect(await done).toEqual({ ok: false, reason: 'cancelled' });
  });

  it('missing permissions or no Page: nothing kept, and Onda takes its access back', async () => {
    const a = setup({ granted: ['pages_show_list'] });
    expect(await a.fb.connect()).toEqual({ ok: false, reason: 'scopes' });
    expect(a.calls.some((c) => c.method === 'DELETE')).toBe(true);
    expect(a.store.size).toBe(0);
    const b = setup({ pages: [] });
    expect(await b.fb.connect()).toEqual({ ok: false, reason: 'noPages' });
    expect(b.store.size).toBe(0);
  });

  it('without the app ID and client token, sign-in is not offered', async () => {
    const { fb } = setup();
    (fb as unknown as { d: { app: null } }).d.app = null;
    expect(await fb.connect()).toEqual({ ok: false, reason: 'notConfigured' });
  });

  it('a sign-in that ran out is dropped; disconnect gives the access back', async () => {
    const a = setup();
    await a.fb.connect();
    a.advance(5_184_000 * 1000 + 1);
    expect(await a.fb.people()).toEqual([]);
    const b = setup();
    await b.fb.connect();
    await b.fb.disconnect('person-1');
    expect(b.calls.at(-1)).toMatchObject({ method: 'DELETE', auth: `Bearer ${TOKEN}` });
    expect(await b.fb.people()).toEqual([]);
  });
});
