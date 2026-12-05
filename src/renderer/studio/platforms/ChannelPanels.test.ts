import { describe, expect, it } from 'vitest';
import { sortKeys } from './ChannelPanels';

describe('a channel’s keys', () => {
  it('lists YouTube’s default key first, then the rest by name', () => {
    const keys = [
      { id: '3', title: 'w6IK6KU5R04' },
      { id: '1', title: 'Church' },
      { id: '2', title: 'Default stream key' },
    ];
    expect(sortKeys(keys).map((k) => k.id)).toEqual(['2', '1', '3']);
  });

  it('then the newest', () => {
    const keys = [
      { id: 'old', title: 'a', created: 1 },
      { id: 'new', title: 'b', created: 5 },
      { id: 'def', title: 'Default stream key', created: 0 },
    ];
    expect(sortKeys(keys).map((k) => k.id)).toEqual(['def', 'new', 'old']);
  });
});
