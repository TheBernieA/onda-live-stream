import { describe, expect, it } from 'vitest';
import { autoEffects } from './autoEffect';

const room = { kind: 'preset', id: 'room-bookshelf' } as const;
const none = { kind: 'none' } as const;

describe('autoEffects', () => {
  it('removes behind every plain camera when a background is picked', () => {
    expect(
      autoEffects(room, [
        { id: 'a', mode: 'none' },
        { id: 'b', mode: 'none' },
      ]),
    ).toEqual({ a: 'remove', b: 'remove' });
  });

  it('leaves cameras alone once any of them has an effect', () => {
    expect(
      autoEffects(room, [
        { id: 'a', mode: 'chroma' },
        { id: 'b', mode: 'none' },
      ]),
    ).toEqual({});
    expect(autoEffects(room, [{ id: 'a', mode: 'blur' }])).toEqual({});
  });

  it('turns Remove back off when the background goes, but keeps blur and green screen', () => {
    expect(
      autoEffects(none, [
        { id: 'a', mode: 'remove' },
        { id: 'b', mode: 'blur' },
        { id: 'c', mode: 'chroma' },
      ]),
    ).toEqual({ a: 'none' });
  });

  it('does nothing without cameras', () => {
    expect(autoEffects(room, [])).toEqual({});
    expect(autoEffects(none, [])).toEqual({});
  });
});
