import { reasonOf, YouTubeError, YOUTUBE_API } from '../youtube/client';
import { z } from 'zod';
import { TokenResponseSchema, type TokenResponse } from './oauth';

/**
 * Google sign-in for YouTube. The client ID is public (it identifies Onda to Google); the
 * "client secret" of a desktop client isn't a real secret either (Google's own words: it ships
 * inside every copy), but it stays out of the repo: it comes from MAIN_VITE_GOOGLE_CLIENT_SECRET
 * at build time (.env.local).
 */
export const GOOGLE = {
  clientId: '598114561789-70tf368mbsi6efm26kdjl9b31fitgo9e.apps.googleusercontent.com',
  authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revoke: 'https://oauth2.googleapis.com/revoke',
  /** Manage the channel's broadcasts (title, start, stop) and read its stats and chat. */
  scopes: ['https://www.googleapis.com/auth/youtube'],
  /** Pick the account (and brand channel) every time; consent again so a refresh token comes back. */
  extra: { prompt: 'select_account consent', access_type: 'offline' },
} as const;

export type Fetch = typeof fetch;

export async function exchangeCode(
  fetchFn: Fetch,
  o: {
    clientId: string;
    clientSecret: string;
    code: string;
    verifier: string;
    redirectUri: string;
  },
): Promise<TokenResponse> {
  const res = await fetchFn(GOOGLE.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: o.clientId,
      client_secret: o.clientSecret,
      code: o.code,
      code_verifier: o.verifier,
      grant_type: 'authorization_code',
      redirect_uri: o.redirectUri,
    }),
  });
  // Google's error body names the problem (invalid_grant, invalid_client); it holds no token.
  if (!res.ok) throw new Error(`token exchange: ${res.status} ${await errorCode(res)}`);
  return TokenResponseSchema.parse(await res.json());
}

const ChannelsSchema = z.object({
  items: z.array(z.object({ id: z.string(), snippet: z.object({ title: z.string() }) })).optional(),
});

/** Thrown when Google no longer accepts a refresh token (revoked, expired, password changed). */
export class RevokedError extends Error {}

/** A fresh access token from the saved refresh token. */
export async function refreshAccess(
  fetchFn: Fetch,
  o: { clientId: string; clientSecret: string; refreshToken: string },
): Promise<TokenResponse> {
  const res = await fetchFn(GOOGLE.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: o.clientId,
      client_secret: o.clientSecret,
      refresh_token: o.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) {
    const code = await errorCode(res);
    if (code === 'invalid_grant') throw new RevokedError('refresh token no longer valid');
    throw new Error(`token refresh: ${res.status} ${code}`);
  }
  return TokenResponseSchema.parse(await res.json());
}

/** The signed-in account's YouTube channel, or null if it has none. */
export async function youtubeChannel(
  fetchFn: Fetch,
  accessToken: string,
): Promise<{ id: string; name: string } | null> {
  const res = await fetchFn(`${YOUTUBE_API}/channels?part=snippet&mine=true`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  // YouTube's own reason (its error shape, not the sign-in's), for the log and the message.
  if (!res.ok) throw new YouTubeError(res.status, await reasonOf(res));
  const first = ChannelsSchema.parse(await res.json()).items?.[0];
  return first ? { id: first.id, name: first.snippet.title } : null;
}

/** Tell Google to forget Onda's access (best effort: the token is deleted here either way). */
export async function revoke(fetchFn: Fetch, token: string): Promise<void> {
  await fetchFn(GOOGLE.revoke, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }),
  }).catch(() => undefined);
}

async function errorCode(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body.error === 'string') return body.error;
    if (body.error && typeof body.error === 'object' && 'status' in body.error)
      return String(body.error.status);
  } catch {
    // not JSON
  }
  return '';
}
