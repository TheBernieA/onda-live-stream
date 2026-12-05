import { z } from 'zod';

/**
 * Talking to Facebook's Graph API (main only: tokens never leave it). Every Facebook module goes
 * through `graphGet` / `graphPost`, which return the JSON body or throw a GraphError with
 * Facebook's own code, and `facebookFailure` turns those into words for the creator.
 */

/** The Graph API version Onda is written against (each lasts about two years). */
export const GRAPH_VERSION = 'v27.0';
export const GRAPH_API = `https://graph.facebook.com/${GRAPH_VERSION}`;

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** A refused Graph call: its HTTP status and Facebook's error code, subcode and type. */
export class GraphError extends Error {
  constructor(
    readonly status: number,
    readonly code: number,
    readonly subcode: number,
    readonly type: string,
    /**
     * Facebook's own explanation, for the log (codes alone don't say "the Page needs 100
     * followers"). Onda's requests carry no secret in what Facebook could quote (tokens go in
     * the header); it's cut short, and log lines go through redactKeys besides.
     */
    readonly said = '',
  ) {
    super(
      `Facebook ${status} ${type} ${code}${subcode ? `/${subcode}` : ''}${said ? `: ${said}` : ''}`,
    );
  }

  /** The token is no longer accepted (expired, password changed, Onda removed in settings). */
  get tokenGone(): boolean {
    return this.code === 190 || this.code === 102;
  }

  /** A permission Onda needs wasn't granted (or was removed since). */
  get permission(): boolean {
    return this.code === 10 || (this.code >= 200 && this.code < 300);
  }
}

const ErrorSchema = z.object({
  error: z.object({
    message: z.string().optional(),
    code: z.number().optional(),
    error_subcode: z.number().optional(),
    type: z.string().optional(),
  }),
});

async function errorOf(res: Response): Promise<GraphError> {
  const parsed = ErrorSchema.safeParse(await res.json().catch(() => ({})));
  const e = parsed.success ? parsed.data.error : {};
  const said = (('message' in e ? e.message : '') ?? '').slice(0, 300);
  return new GraphError(res.status, e.code ?? 0, e.error_subcode ?? 0, e.type ?? '', said);
}

/**
 * The token goes in the Authorization header, never in the address (addresses end up in logs
 * and error messages).
 */
const authorised = (token: string): Record<string, string> => ({
  Authorization: `Bearer ${token}`,
});

export async function graphGet(fetchFn: Fetch, token: string, path: string): Promise<unknown> {
  const res = await fetchFn(`${GRAPH_API}${path}`, { headers: authorised(token) });
  if (!res.ok) throw await errorOf(res);
  return res.json();
}

export async function graphPost(
  fetchFn: Fetch,
  token: string,
  path: string,
  fields: Record<string, string>,
): Promise<unknown> {
  const res = await fetchFn(`${GRAPH_API}${path}`, {
    method: 'POST',
    headers: { ...authorised(token), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });
  if (!res.ok) throw await errorOf(res);
  return res.json();
}

export async function graphDelete(fetchFn: Fetch, token: string, path: string): Promise<void> {
  const res = await fetchFn(`${GRAPH_API}${path}`, {
    method: 'DELETE',
    headers: authorised(token),
  });
  if (!res.ok) throw await errorOf(res);
}

/** Why a Facebook call failed, in words for the creator. */
export function facebookFailure(err: unknown): string {
  if (!(err instanceof GraphError)) return 'Facebook couldn’t be reached. Check your connection.';
  if (err.tokenGone) return 'Facebook signed Onda out. Connect your Facebook account again.';
  if (err.permission)
    return 'Facebook didn’t give Onda permission to go live on this Page. Connect again and allow every permission, and check you manage the Page.';
  if (err.code === 4 || err.code === 17 || err.code === 32 || err.code === 613)
    return 'Facebook is limiting requests right now. Wait a minute and try again.';
  return `Facebook didn’t take it (${err.code || err.status}).`;
}
