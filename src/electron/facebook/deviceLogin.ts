import { z } from 'zod';
import { GRAPH_API, type Fetch } from './graph';

/**
 * Facebook Login for Devices: the sign-in for apps that can't keep a secret. Onda asks Facebook
 * for a short code, the person enters it at facebook.com/device in their own browser (signed in
 * as usual, Onda never sees the password), and Onda asks until Facebook says yes. It needs only
 * the app's ID and client token, which Meta says may be built into an app ("client tokens are
 * embedded in apps, they are not secret"); the App Secret never is.
 */

export interface FacebookApp {
  appId: string;
  clientToken: string;
}

export interface DeviceCode {
  /** Facebook's handle for this sign-in (main only). */
  code: string;
  /** What the person types at the verification address. */
  userCode: string;
  verificationUri: string;
  /** Seconds until the code runs out. */
  expiresIn: number;
  /** Seconds to wait between asks. */
  interval: number;
}

const appToken = (a: FacebookApp): string => `${a.appId}|${a.clientToken}`;

const CodeSchema = z.object({
  code: z.string().min(1),
  user_code: z.string().min(1),
  verification_uri: z.string().min(1),
  expires_in: z.number(),
  interval: z.number(),
});

/** Ask Facebook for a sign-in code for these permissions. */
export async function startDeviceLogin(
  fetchFn: Fetch,
  app: FacebookApp,
  scopes: readonly string[],
): Promise<DeviceCode> {
  const res = await fetchFn(`${GRAPH_API}/device/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ access_token: appToken(app), scope: scopes.join(',') }).toString(),
  });
  if (!res.ok) throw await refusal(res, app);
  const c = CodeSchema.parse(await res.json());
  return {
    code: c.code,
    userCode: c.user_code,
    verificationUri: c.verification_uri,
    expiresIn: c.expires_in,
    interval: c.interval,
  };
}

/** What a refusal of the sign-in itself means for the person setting Onda up. */
export type DeviceRefusal =
  /** The app ID or client token isn't accepted. */
  | 'appKeys'
  /** "Login from Devices" isn't switched on for the app. */
  | 'deviceLoginOff'
  /** Facebook won't give these permissions through code sign-in. */
  | 'devicePermissions'
  | 'other';

/** Facebook refused to start a sign-in, with its own reason (never containing the token). */
export class DeviceLoginRefused extends Error {
  constructor(
    readonly status: number,
    readonly code: number,
    readonly subcode: number,
    readonly kind: DeviceRefusal,
    /** Facebook's words, for the log (the app's token removed). */
    readonly said: string,
  ) {
    super(`Facebook device login ${status} ${code}${subcode ? `/${subcode}` : ''}`);
  }
}

const RefusalSchema = z.object({
  error: z.object({
    code: z.number().optional(),
    error_subcode: z.number().optional(),
    message: z.string().optional(),
  }),
});

/** Sort Facebook's reason into what to fix (pure, for tests). */
export function classifyRefusal(code: number, message: string): DeviceRefusal {
  const m = message.toLowerCase();
  if (/scope|permission/.test(m)) return 'devicePermissions';
  if (/device/.test(m) && /(enable|disabled|not allowed|not supported|turn)/.test(m))
    return 'deviceLoginOff';
  if (code === 190 || code === 102 || /access token|client token|app id|oauth/.test(m))
    return 'appKeys';
  return 'other';
}

async function refusal(res: Response, app: FacebookApp): Promise<DeviceLoginRefused> {
  const parsed = RefusalSchema.safeParse(await res.json().catch(() => ({})));
  const e = parsed.success ? parsed.data.error : {};
  const said = (e.message ?? '').split(app.clientToken).join('[client token]').slice(0, 300);
  return new DeviceLoginRefused(
    res.status,
    e.code ?? 0,
    e.error_subcode ?? 0,
    classifyRefusal(e.code ?? 0, said),
    said,
  );
}

export type DevicePoll =
  | { kind: 'token'; token: string; expiresIn: number | null }
  | { kind: 'pending' }
  /** Asked too often: wait longer. */
  | { kind: 'slowDown' }
  | { kind: 'expired' }
  | { kind: 'error'; reason: string };

/** Facebook's subcodes for a device sign-in that isn't done yet, too eager, or too late. */
const PENDING = 1349174;
const SLOW_DOWN = 1349172;
const EXPIRED = 1349152;

const TokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().optional(),
});
const ErrorSchema = z.object({
  error: z.object({ code: z.number().optional(), error_subcode: z.number().optional() }),
});

/** Has the person entered the code and said yes? */
export async function pollDeviceLogin(
  fetchFn: Fetch,
  app: FacebookApp,
  code: string,
): Promise<DevicePoll> {
  const res = await fetchFn(`${GRAPH_API}/device/login_status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ access_token: appToken(app), code }).toString(),
  });
  const body = (await res.json().catch(() => ({}))) as unknown;
  if (res.ok) {
    const t = TokenSchema.safeParse(body);
    if (t.success)
      return { kind: 'token', token: t.data.access_token, expiresIn: t.data.expires_in ?? null };
    return { kind: 'error', reason: 'no token' };
  }
  const e = ErrorSchema.safeParse(body);
  const sub = e.success ? e.data.error.error_subcode : undefined;
  if (sub === PENDING) return { kind: 'pending' };
  if (sub === SLOW_DOWN) return { kind: 'slowDown' };
  if (sub === EXPIRED) return { kind: 'expired' };
  return {
    kind: 'error',
    reason: `Facebook ${res.status} ${e.success ? (e.data.error.code ?? '') : ''}`.trim(),
  };
}
