import { describe, expect, it } from 'vitest';
import { SOURCE_GROUPS, SOURCE_KINDS, TAGLINE } from './catalog';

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
    expect(SOURCE_GROUPS.map((g) => g.label)).toEqual([
      'Camera · Video',
      'Screen · Window',
      'Audio · Music',
      'Image · Video playback',
      'Text · Graphics',
    ]);
    // Every kind is in exactly one group, and has its few words for the card.
    const grouped = SOURCE_GROUPS.flatMap((g) => g.kinds.map((k) => k.id));
    expect([...grouped].sort()).toEqual(SOURCE_KINDS.map((k) => k.id).sort());
    for (const k of SOURCE_KINDS) expect(TAGLINE[k.id]).toBeTruthy();
  });
});

describe('what works now', () => {
  it('cameras, media, text and the visualizer open their panels; the rest are on their way', () => {
    const now = SOURCE_KINDS.filter((k) => k.opens).map((k) => `${k.id}>${k.opens}`);
    expect(now).toEqual([
      'camera>cameras',
      'video>media',
      'image>media',
      'text>text',
      'text-template>text',
      'visualizer>visualizer',
    ]);
  });
});
