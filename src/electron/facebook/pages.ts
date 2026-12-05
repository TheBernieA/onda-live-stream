import { z } from 'zod';
import { graphGet, type Fetch } from './graph';

/**
 * The Facebook Pages a signed-in person can go live on, each with its own Page access token
 * (main only). One sign-in can manage several Pages; each destination picks one.
 */

export interface Page {
  id: string;
  name: string;
  /** The Page's own token (what live videos are made with). Never leaves main. */
  token: string;
}

const PagesSchema = z.object({
  data: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string(),
      access_token: z.string().min(1).optional(),
      tasks: z.array(z.string()).optional(),
    }),
  ),
  paging: z.object({ next: z.string().optional() }).optional(),
});

/** What a person must be able to do on a Page to stream to it. */
const CAN_GO_LIVE = ['CREATE_CONTENT', 'MANAGE'];

/** At most this many pages of results (100 Pages each) are read. */
const MAX_PAGES_READ = 5;

/** The Pages this person can post live videos to (with their tokens). */
export async function listPages(fetchFn: Fetch, userToken: string): Promise<Page[]> {
  const out: Page[] = [];
  let after = '';
  for (let i = 0; i < MAX_PAGES_READ; i++) {
    const body = PagesSchema.parse(
      await graphGet(
        fetchFn,
        userToken,
        `/me/accounts?fields=id,name,access_token,tasks&limit=100${after}`,
      ),
    );
    for (const p of body.data) {
      const allowed = !p.tasks || p.tasks.some((t) => CAN_GO_LIVE.includes(t));
      if (p.access_token && allowed) out.push({ id: p.id, name: p.name, token: p.access_token });
    }
    const next = body.paging?.next;
    const cursor = next ? new URL(next).searchParams.get('after') : null;
    if (!cursor) break;
    after = `&after=${encodeURIComponent(cursor)}`;
  }
  return out;
}

const MeSchema = z.object({ id: z.string().min(1), name: z.string() });

/** Who signed in (their Facebook id and name). */
export async function whoAmI(
  fetchFn: Fetch,
  userToken: string,
): Promise<{ id: string; name: string }> {
  return MeSchema.parse(await graphGet(fetchFn, userToken, '/me?fields=id,name'));
}

const PermissionsSchema = z.object({
  data: z.array(z.object({ permission: z.string(), status: z.string() })),
});

/** The permissions this person granted Onda (Facebook lets them untick some). */
export async function grantedPermissions(fetchFn: Fetch, userToken: string): Promise<Set<string>> {
  const body = PermissionsSchema.parse(await graphGet(fetchFn, userToken, '/me/permissions'));
  return new Set(body.data.filter((p) => p.status === 'granted').map((p) => p.permission));
}
