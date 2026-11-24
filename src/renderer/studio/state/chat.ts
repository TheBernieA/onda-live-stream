import { create } from 'zustand';
import type { ChatSendResult } from '../contract';
import { applyChatEvent, EMPTY_FEED, type ChatFeed } from '../chat/chatFeed';

interface ChatState extends ChatFeed {
  /**
   * Follow chat while something shows it (the Chat panel). Returns the stop: chat is followed
   * only while needed, because each platform's API allowance is limited.
   */
  follow: () => () => void;
  send: (text: string) => Promise<ChatSendResult>;
}

let followers = 0;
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
      void window.onda.chat.watch(true);
    }
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      if (--followers > 0) return;
      void window.onda.chat.watch(false);
      unsubscribe?.();
      unsubscribe = null;
      set({ status: {} });
    };
  },
  send: async (text) => (await window.onda.chat.send(text)) ?? {},
}));
