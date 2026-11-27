import { isQuota } from '../youtube/broadcasts';
import { z } from 'zod';
import type { ChatMessage } from '../ipcContract';
import { findLiveBroadcast } from '../youtube/broadcasts';
import { PollingProvider, RETRY_MS } from './provider';

/**
 * YouTube live chat through the Data API: find the account's live broadcast, then poll its chat
 * at the pace YouTube asks for (never faster than MIN_POLL_MS). Every call spends the project's
 * daily API allowance, which is why chat is only followed while the Chat panel is showing.
 */

const API = 'https://www.googleapis.com/youtube/v3';
/** Never poll faster than this, whatever YouTube suggests: each poll costs allowance. */
export const MIN_POLL_MS = 5_000;
/** Between looks for a live broadcast while nothing is live (cheap calls, but all day). */
export const OFFLINE_CHECK_MS = 60_000;
/** After the allowance runs out: it resets daily, so look again much later. */
export const QUOTA_WAIT_MS = 30 * 60_000;

const ItemSchema = z.object({
  id: z.string(),
  snippet: z.object({
    type: z.string(),
    publishedAt: z.string().optional(),
    displayMessage: z.string().optional(),
    superChatDetails: z.object({ amountDisplayString: z.string() }).optional(),
    superStickerDetails: z.object({ amountDisplayString: z.string() }).optional(),
    messageDeletedDetails: z.object({ deletedMessageId: z.string() }).optional(),
  }),
  authorDetails: z
    .object({
      displayName: z.string(),
      isVerified: z.boolean().optional(),
      isChatOwner: z.boolean().optional(),
      isChatSponsor: z.boolean().optional(),
      isChatModerator: z.boolean().optional(),
    })
    .optional(),
});
const MessagesSchema = z.object({
  nextPageToken: z.string().optional(),
  pollingIntervalMillis: z.number().optional(),
  offlineAt: z.string().optional(),
  items: z.array(z.unknown()).optional(),
});

const NOTICES = new Set(['newSponsorEvent', 'memberMilestoneChatEvent', 'membershipGiftingEvent']);
const SHOWN = new Set(['textMessageEvent', 'superChatEvent', 'superStickerEvent', ...NOTICES]);

/** YouTube's chat items as Onda's messages, plus the ids of messages a moderator deleted. */
export function readItems(items: readonly unknown[]): {
  messages: ChatMessage[];
  removed: string[];
} {
  const messages: ChatMessage[] = [];
  const removed: string[] = [];
  for (const raw of items) {
    const parsed = ItemSchema.safeParse(raw);
    if (!parsed.success) continue;
    const { id, snippet: s, authorDetails: a } = parsed.data;
    if (s.messageDeletedDetails) removed.push(s.messageDeletedDetails.deletedMessageId);
    if (!SHOWN.has(s.type) || !a) continue;
    const amount = (s.superChatDetails ?? s.superStickerDetails)?.amountDisplayString;
    const at = s.publishedAt ? Date.parse(s.publishedAt) : NaN;
    messages.push({
      id,
      platform: 'youtube',
      author: a.displayName,
      role: a.isChatOwner
        ? 'owner'
        : a.isChatModerator
          ? 'moderator'
          : a.isChatSponsor
            ? 'member'
            : 'viewer',
      verified: a.isVerified ?? false,
      text: s.displayMessage ?? '',
      at: Number.isFinite(at) ? at : Date.now(),
      ...(amount ? { amount } : {}),
      ...(NOTICES.has(s.type) ? { notice: true } : {}),
    });
  }
  return { messages, removed };
}

type ApiAnswer =
  | { ok: true; body: unknown }
  | { ok: false; status: number; reason: string }
  | { ok: false; status: 0; reason: 'signedOut' };

export class YouTubeChat extends PollingProvider {
  protected readonly platform = 'youtube' as const;
  private chatId: string | null = null;
  private pageToken: string | undefined;

  protected reset(): void {
    this.chatId = null;
    this.pageToken = undefined;
  }

  protected async begin(run: number): Promise<void> {
    // The shared finder (it also finds a channel's default "Stream now" broadcast).
    const box: { refused: Exclude<ApiAnswer, { ok: true }> | null } = { refused: null };
    const found = await findLiveBroadcast(async (url) => {
      const r = await this.api(url);
      if (r.ok) return r.body;
      box.refused = r;
      throw new Error(r.reason);
    }).catch(() => null);
    if (!this.current(run)) return;
    if (box.refused) return this.failed(run, box.refused);
    const chatId = found?.liveChatId;
    if (!chatId) {
      this.setStatus('offline');
      this.later(run, OFFLINE_CHECK_MS, () => this.begin(run));
      return;
    }
    this.chatId = chatId;
    this.pageToken = undefined;
    this.setStatus('live');
    await this.poll(run);
  }

  private async poll(run: number): Promise<void> {
    const chatId = this.chatId;
    if (!chatId) return;
    const q = new URLSearchParams({
      liveChatId: chatId,
      part: 'snippet,authorDetails',
      maxResults: '200',
      ...(this.pageToken ? { pageToken: this.pageToken } : {}),
    });
    const r = await this.api(`${API}/liveChat/messages?${q.toString()}`);
    if (!this.current(run)) return;
    if (!r.ok) return this.failed(run, r);

    const body = MessagesSchema.parse(r.body);
    this.pageToken = body.nextPageToken;
    const { messages, removed } = readItems(body.items ?? []);
    if (messages.length) this.d.emit({ type: 'messages', messages });
    if (removed.length) this.d.emit({ type: 'removed', platform: 'youtube', ids: removed });
    if (body.offlineAt) return this.ended(run);
    this.setStatus('live');
    this.later(run, Math.max(MIN_POLL_MS, body.pollingIntervalMillis ?? 0), () => this.poll(run));
  }

  async send(text: string): Promise<boolean> {
    if (!this.chatId) return false;
    const r = await this.api(`${API}/liveChat/messages?part=snippet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        snippet: {
          liveChatId: this.chatId,
          type: 'textMessageEvent',
          textMessageDetails: { messageText: text },
        },
      }),
    });
    return r.ok;
  }

  /** The broadcast ended: back to looking for one. */
  private ended(run: number): void {
    this.reset();
    this.setStatus('offline');
    this.later(run, OFFLINE_CHECK_MS, () => this.begin(run));
  }

  private failed(run: number, r: Exclude<ApiAnswer, { ok: true }>): void {
    if (r.reason === 'signedOut') return this.stop();
    if (['liveChatEnded', 'liveChatNotFound', 'liveChatDisabled'].includes(r.reason))
      return this.ended(run);
    if (isQuota(r.reason)) {
      this.setStatus('quota');
      this.later(run, QUOTA_WAIT_MS, () => this.begin(run));
      return;
    }
    this.d.log.warn('chat call refused', {
      platform: 'youtube',
      status: r.status,
      reason: r.reason,
    });
    this.setStatus('error');
    this.later(run, RETRY_MS, () => this.begin(run));
  }

  /** One API call with the account's token; a refused token is refreshed and tried once more. */
  private async api(url: string, init: RequestInit = {}, retried = false): Promise<ApiAnswer> {
    const token = await this.d.token();
    if (!token) return { ok: false, status: 0, reason: 'signedOut' };
    const res = await this.d.fetch(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 && !retried) {
      this.d.dropToken();
      return this.api(url, init, true);
    }
    const body: unknown = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, body } : { ok: false, status: res.status, reason: reasonOf(body) };
  }
}

/** Google's error reason ("quotaExceeded", "liveChatEnded", …) from an error body. */
function reasonOf(body: unknown): string {
  const parsed = z
    .object({ error: z.object({ errors: z.array(z.object({ reason: z.string() })).optional() }) })
    .safeParse(body);
  return parsed.success ? (parsed.data.error.errors?.[0]?.reason ?? '') : '';
}
