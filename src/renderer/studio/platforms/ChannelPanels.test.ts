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
});
