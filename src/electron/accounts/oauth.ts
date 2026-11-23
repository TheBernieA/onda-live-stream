import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';

/**
 * OAuth for a desktop app (RFC 8252): sign-in happens in the system browser, the answer comes
 * back to a one-off loopback address, and PKCE (RFC 7636) proves the code was asked for by this
 * run of Onda. Pure functions; the loopback server and the token calls use them.
 */

export interface Pkce {
  verifier: string;
  challenge: string;
  /** Ties the browser's answer to this sign-in (a stray or forged callback is ignored). */
  state: string;
}

export const challengeFor = (verifier: string): string =>
  createHash('sha256').update(verifier).digest('base64url');

export function newPkce(): Pkce {
  const verifier = randomBytes(32).toString('base64url');
  return {
    verifier,
    challenge: challengeFor(verifier),
    state: randomBytes(16).toString('base64url'),
  };
}

export function authorizeUrl(
  endpoint: string,
  o: {
    clientId: string;
    redirectUri: string;
    scopes: readonly string[];
    pkce: Pkce;
    extra?: Record<string, string>;
  },
): string {
  const url = new URL(endpoint);
  const params = {
    client_id: o.clientId,
    redirect_uri: o.redirectUri,
    response_type: 'code',
    scope: o.scopes.join(' '),
    code_challenge: o.pkce.challenge,
    code_challenge_method: 'S256',
    state: o.pkce.state,
    ...o.extra,
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

/** Where the browser is sent back to on the loopback server. */
export const CALLBACK_PATH = '/callback';

export type CallbackResult =
  | { kind: 'code'; code: string }
  | { kind: 'denied' }
  | { kind: 'error'; reason: string }
  /** Not the sign-in's answer (a favicon, a stray request): keep waiting. */
  | { kind: 'ignore' };

/** Read one request to the loopback server. */
export function readCallback(url: URL, state: string): CallbackResult {
  if (url.pathname !== CALLBACK_PATH) return { kind: 'ignore' };
  const p = url.searchParams;
  if (p.get('state') !== state) return { kind: 'ignore' };
  const error = p.get('error');
  if (error === 'access_denied') return { kind: 'denied' };
  if (error) return { kind: 'error', reason: error };
  const code = p.get('code');
  return code ? { kind: 'code', code } : { kind: 'error', reason: 'no code' };
}

export const TokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().optional(),
  scope: z.string().optional(),
  token_type: z.string().optional(),
});
export type TokenResponse = z.infer<typeof TokenResponseSchema>;

/**
 * Whether every scope Onda asked for was granted. Google lets people untick permissions on its
 * consent page, so a sign-in can succeed with less than Onda needs.
 */
export function grantedAll(granted: string | undefined, wanted: readonly string[]): boolean {
  if (granted === undefined) return true; // the provider grants all or nothing
  const have = new Set(granted.split(/\s+/));
  return wanted.every((s) => have.has(s));
}
