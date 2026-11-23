import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT,
  DOCK_IDS,
  hideDock,
  moveDock,
  normalizeLayout,
  resizeZone,
  showDock,
  SIZE_LIMITS,
  toggleCollapsed,
} from './dockLayout';

const L = DEFAULT_LAYOUT;
const all = (l: typeof L) => [...l.zones.left, ...l.zones.right, ...l.zones.bottom, ...l.hidden];

describe('dock layout', () => {
  it('starts with every dock exactly once', () => {
    expect(all(L).sort()).toEqual([...DOCK_IDS].sort());
  });

  it('moves a dock to another zone at a position', () => {
    const l = moveDock(L, 'chat', 'left', 1);
    expect(l.zones.left).toEqual(['scenes', 'chat', 'sources']);
    expect(l.zones.right).not.toContain('chat');
    expect(all(l)).toHaveLength(DOCK_IDS.length);
  });

  it('reorders within a zone using positions as they were before the move', () => {
    const three = moveDock(L, 'guests', 'left', 2); // left: scenes, sources, guests
    // Drop "scenes" before "guests" (index 2): it lands between sources and guests.
    expect(moveDock(three, 'scenes', 'left', 2).zones.left).toEqual([
      'sources',
      'scenes',
      'guests',
    ]);
    // Drop "guests" at the top.
    expect(moveDock(three, 'guests', 'left', 0).zones.left).toEqual([
      'guests',
      'scenes',
      'sources',
    ]);
    // Drop at the end.
    expect(moveDock(three, 'scenes', 'left', 3).zones.left).toEqual([
      'sources',
      'guests',
      'scenes',
    ]);
  });

  it('clamps an out-of-range index', () => {
    expect(moveDock(L, 'mixer', 'left', 99).zones.left.at(-1)).toBe('mixer');
    expect(moveDock(L, 'mixer', 'left', -5).zones.left[0]).toBe('mixer');
  });

  it('hides and shows a dock back in its home zone', () => {
    const moved = moveDock(L, 'chat', 'bottom', 0);
    const hidden = hideDock(moved, 'chat');
    expect([...hidden.zones.left, ...hidden.zones.right, ...hidden.zones.bottom]).not.toContain(
      'chat',
    );
    expect(hidden.hidden).toEqual(['chat']);
    const shown = showDock(hidden, 'chat');
    expect(shown.zones.right.at(-1)).toBe('chat');
    expect(shown.hidden).toEqual([]);
    expect(showDock(L, 'chat')).toBe(L);
  });

  it('moving a hidden dock shows it', () => {
    const l = moveDock(hideDock(L, 'mixer'), 'mixer', 'right', 0);
    expect(l.hidden).toEqual([]);
    expect(l.zones.right[0]).toBe('mixer');
  });

  it('toggles collapse', () => {
    const l = toggleCollapsed(L, 'scenes');
    expect(l.collapsed).toContain('scenes');
    expect(toggleCollapsed(l, 'scenes').collapsed).not.toContain('scenes');
  });

  it('keeps zone sizes within limits', () => {
    expect(resizeZone(L, 'left', 10).sizes.left).toBe(SIZE_LIMITS.left[0]);
    expect(resizeZone(L, 'bottom', 9999).sizes.bottom).toBe(SIZE_LIMITS.bottom[1]);
    expect(resizeZone(L, 'right', 300.4).sizes.right).toBe(300);
  });

  it('repairs a saved layout from an older or damaged version', () => {
    const l = normalizeLayout({
      zones: { left: ['scenes', 'gone', 'scenes'], right: ['chat'], bottom: [] },
      hidden: ['mixer', 'nope'],
      collapsed: ['chat', 'nope'],
      sizes: { left: 5, right: 300, bottom: 5000 },
    });
    expect(l.zones.left).toEqual(['scenes', 'sources']);
    expect(l.hidden).toEqual(['mixer']);
    expect(l.collapsed).toEqual(['chat']);
    expect(all(l).sort()).toEqual([...DOCK_IDS].sort());
    expect(l.sizes).toEqual({
      left: SIZE_LIMITS.left[0],
      right: 300,
      bottom: SIZE_LIMITS.bottom[1],
    });
  });
});
