import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT,
  DOCK_IDS,
  hideDock,
  moveDock,
  normalizeLayout,
  resizeZone,
  setWeights,
  showDock,
  SIZE_LIMITS,
  splitShares,
  toggleCollapsed,
} from './dockLayout';

const L = DEFAULT_LAYOUT;
const all = (l: typeof L) => [...l.zones.right, ...l.zones.bottom, ...l.hidden];

describe('dock layout', () => {
  it('starts with every dock exactly once, nothing on the left', () => {
    expect(all(L).sort()).toEqual([...DOCK_IDS].sort());
    expect(Object.keys(L.zones)).toEqual(['right', 'bottom']);
  });

  it('moves a dock to another zone at a position', () => {
    const l = moveDock(L, 'chat', 'bottom', 1);
    expect(l.zones.bottom).toEqual(['scenes', 'chat', 'sources', 'mixer']);
    expect(l.zones.right).toEqual(['guests']);
    expect(all(l)).toHaveLength(DOCK_IDS.length);
  });

  it('reorders within a zone using positions as they were before the move', () => {
    // Drop "scenes" before "mixer" (index 2): it lands between sources and mixer.
    expect(moveDock(L, 'scenes', 'bottom', 2).zones.bottom).toEqual(['sources', 'scenes', 'mixer']);
    expect(moveDock(L, 'mixer', 'bottom', 0).zones.bottom).toEqual(['mixer', 'scenes', 'sources']);
    expect(moveDock(L, 'scenes', 'bottom', 3).zones.bottom).toEqual(['sources', 'mixer', 'scenes']);
  });

  it('clamps an out-of-range index', () => {
    expect(moveDock(L, 'chat', 'bottom', 99).zones.bottom.at(-1)).toBe('chat');
    expect(moveDock(L, 'chat', 'bottom', -5).zones.bottom[0]).toBe('chat');
  });

  it('hides and shows a dock back in its home zone', () => {
    const hidden = hideDock(moveDock(L, 'chat', 'bottom', 0), 'chat');
    expect([...hidden.zones.right, ...hidden.zones.bottom]).not.toContain('chat');
    expect(hidden.hidden).toEqual(['channel', 'chat']);
    const shown = showDock(hidden, 'chat');
    expect(shown.zones.right.at(-1)).toBe('chat');
    expect(shown.hidden).toEqual(['channel']);
    expect(showDock(L, 'chat')).toBe(L);
  });

  it('moving a hidden dock shows it', () => {
    const l = moveDock(hideDock(L, 'mixer'), 'mixer', 'right', 0);
    expect(l.hidden).toEqual(['channel']);
    expect(l.zones.right[0]).toBe('mixer');
  });

  it('toggles collapse', () => {
    const l = toggleCollapsed(L, 'scenes');
    expect(l.collapsed).toContain('scenes');
    expect(toggleCollapsed(l, 'scenes').collapsed).not.toContain('scenes');
  });

  it('keeps zone sizes within limits', () => {
    expect(resizeZone(L, 'right', 10).sizes.right).toBe(SIZE_LIMITS.right[0]);
    expect(resizeZone(L, 'bottom', 9999).sizes.bottom).toBe(SIZE_LIMITS.bottom[1]);
    expect(resizeZone(L, 'right', 300.4).sizes.right).toBe(300);
  });

  it('repairs a saved layout: unknown, repeated and left-zone docks go home', () => {
    const l = normalizeLayout({
      zones: { left: ['scenes', 'brand'], right: ['chat', 'chat', 'gone'], bottom: [] },
      hidden: ['mixer', 'nope'],
      collapsed: ['chat', 'nope'],
      sizes: { right: 5, bottom: 5000 },
    });
    expect(l.zones.right).toEqual(['chat', 'guests']);
    expect(l.zones.bottom).toEqual(['scenes', 'sources']);
    // The Channel dock (newer than this layout) stays hidden until the window is docked.
    expect(l.hidden).toEqual(['mixer', 'channel']);
    expect(l.collapsed).toEqual(['chat']);
    expect(all(l).sort()).toEqual([...DOCK_IDS].sort());
    expect(l.sizes).toEqual({ right: SIZE_LIMITS.right[0], bottom: SIZE_LIMITS.bottom[1] });
  });
});

describe('the Channel dock', () => {
  it('starts hidden, and shows in the bottom zone when the window is docked', () => {
    expect(L.hidden).toContain('channel');
    const shown = showDock(L, 'channel');
    expect(shown.zones.bottom.at(-1)).toBe('channel');
    expect(shown.hidden).not.toContain('channel');
  });
});

describe('dividers between docks', () => {
  it('moves space from one neighbour to the other, keeping their total', () => {
    const [a, b] = splitShares({ share: 1, px: 300 }, { share: 1, px: 300 }, 100, 150);
    expect(a + b).toBeCloseTo(2);
    expect(a / (a + b)).toBeCloseTo(400 / 600);
  });

  it('stops at the smallest size either may have', () => {
    const [a, b] = splitShares({ share: 1, px: 300 }, { share: 2, px: 600 }, -500, 200);
    expect(a / (a + b)).toBeCloseTo(200 / 900);
    const [c] = splitShares({ share: 1, px: 300 }, { share: 1, px: 300 }, 1000, 200);
    expect(c / 2).toBeCloseTo(400 / 600);
  });

  it('keeps shares that are saved, and drops nonsense', () => {
    const l = setWeights(DEFAULT_LAYOUT, [
      ['scenes', 0.8],
      ['sources', 1.2],
    ]);
    expect(l.weights).toEqual({ scenes: 0.8, sources: 1.2 });
    const n = normalizeLayout({
      ...l,
      weights: { scenes: 0.8, gone: 2, mixer: -1, chat: Number.NaN },
    });
    expect(n.weights).toEqual({ scenes: 0.8 });
  });
});
