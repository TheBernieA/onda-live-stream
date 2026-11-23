import { describe, expect, it } from 'vitest';
import { SOURCE_GROUPS, SOURCE_KINDS } from './catalog';

describe('source catalogue', () => {
  it('has unique ids and something to say about each source', () => {
    const ids = SOURCE_KINDS.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of SOURCE_KINDS) {
      expect(k.summary.length).toBeGreaterThan(10);
      expect(k.details.length).toBeGreaterThan(0);
    }
  });

  it('groups capture, media and Onda’s own sources', () => {
    expect(SOURCE_GROUPS.map((g) => g.label)).toEqual(['Capture', 'Media', 'Onda']);
  });
});
