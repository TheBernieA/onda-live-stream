import { describe, expect, it } from 'vitest';
import type { KeyChannel } from '../contract';
import { channelsNeedingDestination } from './channelDestinations';

const ch = (id: string) => ({ id, name: `Channel ${id}` });
const streamsTo = (id: string): KeyChannel => ({
  state: 'channel',
  platform: 'youtube',
  id,
  name: id,
});

describe('a destination for every connected channel', () => {
  it('adds one for a channel no destination streams to', () => {
    const plan = channelsNeedingDestination([ch('A'), ch('B')], [streamsTo('A')], new Set());
    expect(plan.add.map((c) => c.id)).toEqual(['B']);
    expect(plan.handled).toEqual(['A', 'B']);
  });

  it('never again for a channel already handled (a deleted destination stays deleted)', () => {
    const plan = channelsNeedingDestination([ch('A'), ch('B')], [], new Set(['A', 'B']));
    expect(plan.add).toEqual([]);
  });

  it('waits while a destination’s channel isn’t known (no duplicate when offline)', () => {
    const unknown: KeyChannel = { state: 'unknown' };
    expect(channelsNeedingDestination([ch('B')], [unknown], new Set()).wait).toBe(true);
    expect(channelsNeedingDestination([ch('B')], [undefined], new Set()).wait).toBe(true);
  });

  it('a destination on a key from no connected channel doesn’t count as that channel', () => {
    const other: KeyChannel = { state: 'other' };
    expect(channelsNeedingDestination([ch('B')], [other], new Set()).add).toHaveLength(1);
  });
});
