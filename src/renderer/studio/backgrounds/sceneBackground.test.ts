import { describe, expect, it } from 'vitest';
import {
  sameBackground,
  SceneBackgroundSchema,
  setBackground,
  withoutMedia,
  withoutScene,
} from './sceneBackground';

describe('scene backgrounds', () => {
  it('sets one scene or several; none removes the entry', () => {
    let all = setBackground({}, ['a', 'b'], { kind: 'preset', id: 'aurora' });
    expect(Object.keys(all)).toEqual(['a', 'b']);
    all = setBackground(all, ['a'], { kind: 'none' });
    expect(all).toEqual({ b: { kind: 'preset', id: 'aurora' } });
  });

  it('forgets a removed file and a removed scene', () => {
    const all = {
      a: { kind: 'media', mediaId: 'm1' },
      b: { kind: 'media', mediaId: 'm2' },
      c: { kind: 'preset', id: 'ocean' },
    } as const;
    expect(Object.keys(withoutMedia(all, 'm1'))).toEqual(['b', 'c']);
    expect(Object.keys(withoutScene(all, 'c'))).toEqual(['a', 'b']);
  });

  it('accepts only the three kinds', () => {
    expect(SceneBackgroundSchema.safeParse({ kind: 'preset', id: 'aurora' }).success).toBe(true);
    expect(SceneBackgroundSchema.safeParse({ kind: 'url', url: 'https://x' }).success).toBe(false);
  });

  it('compares backgrounds by value', () => {
    expect(sameBackground({ kind: 'preset', id: 'a' }, { kind: 'preset', id: 'a' })).toBe(true);
    expect(sameBackground({ kind: 'preset', id: 'a' }, { kind: 'none' })).toBe(false);
  });
});
