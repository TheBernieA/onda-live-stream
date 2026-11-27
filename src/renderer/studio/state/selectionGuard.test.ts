import { describe, expect, it } from 'vitest';
import { TEXT_STYLE_DEFAULTS, type TextSceneItem } from '../scenes/sceneItems';
import { stillShown } from './selectionGuard';

const item = (id: string, visible = true): TextSceneItem => ({
  id,
  type: 'text',
  template: 'title',
  title: '',
  subtitle: '',
  accent: '',
  speed: 1,
  ...TEXT_STYLE_DEFAULTS,
  visible,
  placement: { anchor: 'center', x: 0, y: 0, size: 0.5, margin: 0 },
});
const studio = {
  studioMode: true,
  previewSceneId: 'a',
  activeSceneId: 'b',
  items: { a: [item('1'), item('2', false)] },
};

describe('stillShown', () => {
  it('keeps an item that is visible in Preview’s scene', () => {
    expect(stillShown({ sceneId: 'a', itemId: '1', stage: 'edit' }, studio)).toBe(true);
  });
  it('keeps a hidden item (to edit it from the lists)', () => {
    expect(stillShown({ sceneId: 'a', itemId: '2', stage: 'edit' }, studio)).toBe(true);
  });
  it('lets go when Preview moves to another scene, or the item is gone', () => {
    expect(
      stillShown({ sceneId: 'a', itemId: '1', stage: 'edit' }, { ...studio, previewSceneId: 'b' }),
    ).toBe(false);
    expect(stillShown({ sceneId: 'a', itemId: '9', stage: 'edit' }, studio)).toBe(false);
  });
  it('lets go when studio mode changes the stage it was picked on', () => {
    expect(
      stillShown({ sceneId: 'a', itemId: '1', stage: 'edit' }, { ...studio, studioMode: false }),
    ).toBe(false);
    expect(stillShown({ sceneId: 'b', itemId: '1', stage: 'single' }, studio)).toBe(false);
  });
});
