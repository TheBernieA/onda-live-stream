import { z } from 'zod';
import type { ChatMessage } from '../ipcContract';
import { GraphError, graphGet, graphPost } from '../facebook/graph';
import { PollingProvider, type ProviderDeps } from './provider';

/**
 * Facebook comments on the Page live videos Onda is streaming to (FacebookLive), read with the
 * Page's token: the newest ones every POLL_MS, each passed on once. Replies go to every one of
 * those live videos as the Page. Reading needs pages_read_user_content and replying
 * pages_manage_engagement (both asked for, as optional, at sign-in); refused, the status says so.
 */

/** Between reads of the comments while live (a Page's allowance is generous; chat feels live). */
export const POLL_MS = 4000;
/** Between looks for a live video while none is being streamed (no call to Facebook). */
export const WAIT_MS = 5000;
/** After Facebook refused the permission: look again now and then (connecting again fixes it). */
const REFUSED_WAIT_MS = 60_000;
/** Comments read per look (the newest). */
const PAGE = 50;
/** Ids remembered so each comment is passed on once. */
const SEEN_MAX = 2000;

export interface LiveVideoRef {
  videoId: string;
  pageId: string;
}

export interface FacebookChatDeps extends ProviderDeps {
  /** The Page live videos being streamed now. */
  videos: () => LiveVideoRef[];
  /** A Page's token (main only), or null when the Page isn't reachable any more. */
  pageToken: (pageId: string) => Promise<string | null>;
}

const CommentSchema = z.object({
  id: z.string().min(1),
  message: z.string().optional(),
  created_time: z.string().optional(),
  from: z.object({ id: z.string().optional(), name: z.string().optional() }).optional(),
});
const CommentsSchema = z.object({ data: z.array(z.unknown()).default([]) });

/** Facebook's time ("2026-12-05T12:00:00+0000") as ms; `fallback` if it can't be read. */
export function facebookTime(s: string | undefined, fallback: number): number {
  if (!s) return fallback;
  const ms = Date.parse(s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isFinite(ms) ? ms : fallback;
}

/** Facebook comments as Onda's chat messages (oldest first); the Page's own are the owner's. */
export function readComments(
  items: readonly unknown[],
  pageId: string,
  now: number,
): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const raw of items) {
    const c = CommentSchema.safeParse(raw);
    if (!c.success || !c.data.message?.trim()) continue;
    const from = c.data.from;
    out.push({
      id: c.data.id,
      platform: 'facebook',
      // Facebook leaves out who wrote it unless the commenter's privacy allows it.
      author: from?.name?.trim() || 'Facebook user',
      role: from?.id === pageId ? 'owner' : 'viewer',
      verified: false,
      text: c.data.message.trim(),
      at: facebookTime(c.data.created_time, now),
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

export class FacebookChat extends PollingProvider {
  protected readonly platform = 'facebook' as const;
  private readonly seen = new Set<string>();

  constructor(private readonly f: FacebookChatDeps) {
    super(f);
  }

  protected begin(run: number): Promise<void> {
    return this.poll(run);
  }

  protected reset(): void {
    this.seen.clear();
  }

  private async poll(run: number): Promise<void> {
    const videos = this.f.videos();
    if (!videos.length) {
      this.setStatus('offline');
      this.later(run, WAIT_MS, () => this.poll(run));
      return;
    }
    const fresh: ChatMessage[] = [];
    for (const v of videos) {
      const token = await this.f.pageToken(v.pageId);
      if (!this.current(run)) return;
      if (!token) continue;
      let json: unknown;
      try {
        json = await graphGet(
          this.f.fetch,
          token,
          `/${encodeURIComponent(v.videoId)}/comments?fields=id,message,created_time,from{id,name}` +
            `&order=reverse_chronological&live_filter=no_filter&limit=${PAGE}`,
        );
      } catch (err) {
        if (err instanceof GraphError && err.permission) {
          this.f.log.warn('facebook comments refused', { video: v.videoId, code: err.code });
          this.setStatus('noPermission');
          this.later(run, REFUSED_WAIT_MS, () => this.poll(run));
          return;
        }
        throw err; // the provider's retry
      }
      if (!this.current(run)) return;
      const { data } = CommentsSchema.parse(json);
      for (const m of readComments(data, v.pageId, Date.now())) {
        if (this.seen.has(m.id)) continue;
        this.remember(m.id);
        fresh.push(m);
      }
    }
    if (fresh.length) this.f.emit({ type: 'messages', messages: fresh });
    this.setStatus('live');
    this.later(run, POLL_MS, () => this.poll(run));
  }

  private remember(id: string): void {
    this.seen.add(id);
    if (this.seen.size <= SEEN_MAX) return;
    const oldest = this.seen.values().next().value;
    if (oldest !== undefined) this.seen.delete(oldest);
  }

  /** Replies as the Page on every live video being streamed; true if any took it. */
  async send(text: string): Promise<boolean> {
    const message = text.trim();
    if (!message) return false;
    let ok = false;
    for (const v of this.f.videos()) {
      const token = await this.f.pageToken(v.pageId);
      if (!token) continue;
      try {
        await graphPost(this.f.fetch, token, `/${encodeURIComponent(v.videoId)}/comments`, {
          message,
        });
        ok = true;
      } catch (err) {
        this.f.log.warn('facebook comment not sent', {
          video: v.videoId,
          code: err instanceof GraphError ? err.code : 0,
        });
      }
    }
    return ok;
  }
}
