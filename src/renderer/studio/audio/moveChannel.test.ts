import { describe, expect, it } from 'vitest';
import { moveChannel, newChannel } from './mixerModel';

const chs = ['mic', 'desktop', 'media'].map((k) => newChannel(k, k, k as 'mic'));
const ids = (l: { id: string }[]) => l.map((c) => c.id);

describe('reordering mixer channels', () => {
  it('moves a channel to its new place among the others', () => {
    expect(ids(moveChannel(chs, 'media', 0))).toEqual(['media', 'mic', 'desktop']);
    expect(ids(moveChannel(chs, 'mic', 2))).toEqual(['desktop', 'media', 'mic']);
    expect(ids(moveChannel(chs, 'mic', 99))).toEqual(['desktop', 'media', 'mic']);
  });

  it('leaves the list as it is for an unknown channel', () => {
    expect(ids(moveChannel(chs, 'nope', 0))).toEqual(['mic', 'desktop', 'media']);
  });
});
