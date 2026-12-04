import { describe, expect, it } from 'vitest';
import {
  classifyRefusal,
  DeviceLoginRefused,
  pollDeviceLogin,
  startDeviceLogin,
} from './deviceLogin';

describe('device login refusals', () => {
  it('sorts Facebook’s reasons into what to fix', () => {
    expect(classifyRefusal(100, 'Invalid Scope: pages_manage_posts')).toBe('devicePermissions');
    expect(classifyRefusal(3, 'Device login is not enabled for this app')).toBe('deviceLoginOff');
    expect(classifyRefusal(190, 'Invalid OAuth access token')).toBe('appKeys');
    expect(classifyRefusal(1, 'An unknown error occurred')).toBe('other');
  });

  it('keeps Facebook’s words but never the client token', async () => {
    const app = { appId: '123', clientToken: 'secret-ish-token' };
    const fetchFn = () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: { code: 190, message: 'Invalid OAuth access token: 123|secret-ish-token' },
          }),
          { status: 400 },
        ),
      );
    const err = await startDeviceLogin(fetchFn, app, ['pages_show_list']).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DeviceLoginRefused);
    const r = err as DeviceLoginRefused;
    expect(r.kind).toBe('appKeys');
    expect(r.said).not.toContain('secret-ish-token');
  });
});

describe('pollDeviceLogin', () => {
  const app = { appId: '1', clientToken: 'ct' };
  const answer = (status: number, body: unknown) => () =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  it('reads "not yet" whether Facebook sends it as an error status or a 200', async () => {
    const pending = { error: { code: 31, error_subcode: 1349174 } };
    expect(await pollDeviceLogin(answer(400, pending), app, 'c')).toEqual({ kind: 'pending' });
    expect(await pollDeviceLogin(answer(200, pending), app, 'c')).toEqual({ kind: 'pending' });
  });
  it('takes the token with its lifetime as a number or as text', async () => {
    expect(
      await pollDeviceLogin(answer(200, { access_token: 'T', expires_in: '5183999' }), app, 'c'),
    ).toEqual({
      kind: 'token',
      token: 'T',
      expiresIn: 5183999,
    });
    expect(
      await pollDeviceLogin(answer(200, { access_token: 'T', expires_in: 0 }), app, 'c'),
    ).toEqual({
      kind: 'token',
      token: 'T',
      expiresIn: null,
    });
  });
  it('anything else is an error that names its fields, never their values', async () => {
    const r = await pollDeviceLogin(answer(200, { weird: 'SECRET' }), app, 'c');
    expect(r).toEqual({ kind: 'error', reason: 'no token (fields: weird)' });
  });
});
