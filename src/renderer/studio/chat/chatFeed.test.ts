import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../../../electron/ipcContract';
import { applyChatEvent, canSend, EMPTY_FEED, FEED_LIMIT } from './chatFeed';

const msg = (id: string, at: number): ChatMessage => ({
  id,
  platform: 'youtube',
  author: 'a',
  role: 'viewer',
  verified: false,
  text: id,
  at,
});

describe('applyChatEvent', () => {
  it('adds new messages in time order, once each', () => {
    let f = applyChatEvent(EMPTY_FEED, { type: 'messages', messages: [msg('b', 2), msg('a', 1)] });
    f = applyChatEvent(f, { type: 'messages', messages: [msg('b', 2), msg('c', 3)] });
    expect(f.messages.map((m) => m.id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps the newest messages only', () => {
    const many = Array.from({ length: FEED_LIMIT + 5 }, (_, i) => msg(String(i), i));
    const f = applyChatEvent(EMPTY_FEED, { type: 'messages', messages: many });
    expect(f.messages).toHaveLength(FEED_LIMIT);
    expect(f.messages[0]?.id).toBe('5');
  });

  it('drops messages a moderator deleted', () => {
    const f = applyChatEvent(
      applyChatEvent(EMPTY_FEED, { type: 'messages', messages: [msg('a', 1), msg('b', 2)] }),
      { type: 'removed', platform: 'youtube', ids: ['a'] },
    );
    expect(f.messages.map((m) => m.id)).toEqual(['b']);
  });

  it('tracks each platform’s status; a stopped chat leaves', () => {
    let f = applyChatEvent(EMPTY_FEED, { type: 'status', platform: 'youtube', status: 'live' });
    expect(canSend(f.status)).toBe(true);
    f = applyChatEvent(f, { type: 'status', platform: 'youtube', status: null });
    expect(f.status).toEqual({});
    expect(canSend(f.status)).toBe(false);
  });
});
