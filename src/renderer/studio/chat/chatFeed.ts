import type {
  AccountPlatform,
  ChatEvent,
  ChatMessage,
  ChatStatus,
} from '../../../electron/ipcContract';

/** The unified chat as the page keeps it: newest last, each platform's status. */
export interface ChatFeed {
  messages: ChatMessage[];
  status: Partial<Record<AccountPlatform, ChatStatus>>;
}

/** How many messages the feed keeps (older ones scroll away for good). */
export const FEED_LIMIT = 400;

export const EMPTY_FEED: ChatFeed = { messages: [], status: {} };

const keyOf = (m: Pick<ChatMessage, 'platform' | 'id'>): string => `${m.platform}:${m.id}`;

/** One event from main applied to the feed (pure; the same message twice is kept once). */
export function applyChatEvent(feed: ChatFeed, e: ChatEvent): ChatFeed {
  switch (e.type) {
    case 'messages': {
      const seen = new Set(feed.messages.map(keyOf));
      const fresh = e.messages.filter((m) => !seen.has(keyOf(m)));
      if (!fresh.length) return feed;
      // Platforms deliver in order; across platforms, order by time.
      const merged = [...feed.messages, ...fresh].sort((a, b) => a.at - b.at);
      return { ...feed, messages: merged.slice(-FEED_LIMIT) };
    }
    case 'removed': {
      const gone = new Set(e.ids.map((id) => keyOf({ platform: e.platform, id })));
      const kept = feed.messages.filter((m) => !gone.has(keyOf(m)));
      return kept.length === feed.messages.length ? feed : { ...feed, messages: kept };
    }
    case 'status': {
      const others = Object.entries(feed.status).filter(([p]) => p !== e.platform);
      const status = Object.fromEntries(
        e.status ? [...others, [e.platform, e.status]] : others,
      ) as ChatFeed['status'];
      return { ...feed, status };
    }
  }
}

/** Some chat can take a message now. */
export const canSend = (status: ChatFeed['status']): boolean =>
  Object.values(status).some((s) => s === 'live');
