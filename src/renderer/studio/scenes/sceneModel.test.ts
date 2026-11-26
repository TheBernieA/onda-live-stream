import { describe, expect, it } from 'vitest';
import {
  addScene,
  normalizeScenes,
  removeScene,
  selectScene,
  setStudioMode,
  takeLive,
  type SceneState,
} from './sceneModel';

const base: SceneState = {
  scenes: [
    { id: 'a', name: 'Main' },
    { id: 'b', name: 'Starting soon' },
    { id: 'c', name: 'BRB' },
  ],
  activeSceneId: 'a',
  previewSceneId: 'a',
  studioMode: false,
};
const studio = setStudioMode(base, true);

describe('scenes', () => {
  it('selecting goes straight to Live normally', () => {
    expect(selectScene(base, 'b').activeSceneId).toBe('b');
    expect(selectScene(base, 'zzz')).toBe(base);
  });

  it('in studio mode, selecting prepares in Edit and Live is untouched', () => {
    const s = selectScene(studio, 'b');
    expect(s.previewSceneId).toBe('b');
    expect(s.activeSceneId).toBe('a');
  });

  it('taking live sends Edit to Live and keeps Edit', () => {
    const s = takeLive(selectScene(studio, 'c'));
    expect(s.activeSceneId).toBe('c');
    expect(s.previewSceneId).toBe('c');
    expect(takeLive(selectScene(base, 'b'))).toEqual(selectScene(base, 'b'));
  });

  it('entering studio mode starts Edit from Live', () => {
    const s = setStudioMode(selectScene(base, 'b'), true);
    expect(s.previewSceneId).toBe('b');
    expect(setStudioMode(s, false)).toMatchObject({ studioMode: false, activeSceneId: 'b' });
  });

  it('a new scene opens in Edit in studio mode, on air otherwise', () => {
    const n = { id: 'd', name: 'Scene 4' };
    expect(addScene(studio, n)).toMatchObject({ previewSceneId: 'd', activeSceneId: 'a' });
    expect(addScene(base, n).activeSceneId).toBe('d');
  });

  it('deleting moves Edit and Live off the deleted scene, never deletes the last', () => {
    const s = removeScene(takeLive(selectScene(studio, 'b')), 'b');
    expect(s.activeSceneId).toBe('a');
    expect(s.previewSceneId).toBe('a');
    const one = { ...base, scenes: [{ id: 'a', name: 'Main' }] };
    expect(removeScene(one, 'a')).toBe(one);
  });

  it('repairs ids from a saved studio', () => {
    expect(
      normalizeScenes({ ...base, activeSceneId: 'gone', previewSceneId: 'gone' }),
    ).toMatchObject({
      activeSceneId: 'a',
      previewSceneId: 'a',
    });
    expect(
      normalizeScenes({ ...base, activeSceneId: 'b', previewSceneId: '' }).previewSceneId,
    ).toBe('b');
  });
});
