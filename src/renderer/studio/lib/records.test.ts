import { describe, expect, it } from 'vitest';
import { withoutKey } from './records';

describe('a record without a key', () => {
  it('drops just that key, and keeps the same record when it has none', () => {
    const r = { a: 1, b: 2 };
    expect(withoutKey(r, 'a')).toEqual({ b: 2 });
    expect(withoutKey(r, 'c')).toBe(r);
  });
});
