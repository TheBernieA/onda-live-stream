import { describe, expect, it } from 'vitest';
import { classifyRefusal, startDeviceLogin, DeviceLoginRefused } from './deviceLogin';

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
