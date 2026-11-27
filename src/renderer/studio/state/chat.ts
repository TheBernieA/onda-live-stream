import { create } from 'zustand';
import type { ChatSendResult } from '../contract';
import { applyChatEvent, EMPTY_FEED, type ChatFeed } from '../chat/chatFeed';
import { useStudioStore } from './studio';

interface ChatState extends ChatFeed {
  /**
   * Follow chat while something shows it (the Chat panel). Returns the stop: chat is followed
   * only while needed, because each platform's API allowance is limited.
   */
  follow: () => () => void;
  send: (text: string) => Promise<ChatSendResult>;
}

let followers = 0;

/** The turned-on destinations whose stream keys pick the channel to follow (main matches them). */
const keyed = (): string[] =>
  useStudioStore
    .getState()
    .destinations.filter((d) => d.enabled && d.platform === 'youtube')
    .map((d) => d.id);
let stopWatchingDestinations: (() => void) | null = null;
// A new page (first load or a reload) isn't following yet: tell main, which may still be
// following for the page that was here before.
void window.onda.chat.watch(false);
let unsubscribe: (() => void) | null = null;

export const useChatStore = create<ChatState>()((set) => ({
  ...EMPTY_FEED,
  follow: () => {
    if (followers++ === 0) {
      unsubscribe = window.onda.chat.onEvent((e) =>
        set((s) => applyChatEvent({ messages: s.messages, status: s.status }, e)),
      );
      void window.onda.chat.watch(true, keyed());
      // A destination turned on or off, or a new key: follow that channel's chat instead.
      let last = keyed().join();
      stopWatchingDestinations = useStudioStore.subscribe((st, prev) => {
        if (st.destinations === prev.destinations) return;
        const now = keyed().join();
        if (now === last) return;
        last = now;
        void window.onda.chat.watch(true, keyed());
      });
    }
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      if (--followers > 0) return;
      void window.onda.chat.watch(false);
      stopWatchingDestinations?.();
      stopWatchingDestinations = null;
      unsubscribe?.();
      unsubscribe = null;
      set({ status: {} });
    };
  },
  send: async (text) => (await window.onda.chat.send(text)) ?? {},
}));

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
