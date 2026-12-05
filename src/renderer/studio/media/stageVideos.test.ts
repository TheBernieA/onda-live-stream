import { describe, expect, it } from 'vitest';
import { groupVideos, videosOf } from './stageVideos';
import type { SceneItem } from '../scenes/sceneItems';

const item = (id: string, kind: 'video' | 'image' | 'audio', visible = true) =>
  ({
    id,
    type: 'media',
    kind,
    visible,
    mediaId: 'm',
    name: id,
    aspect: 0.5625,
    loop: false,
    muted: false,
  }) as unknown as SceneItem;

describe('stage videos', () => {
  it('keeps shown videos and sounds only', () => {
    expect(
      videosOf([
        item('a', 'video'),
        item('b', 'image'),
        item('c', 'video', false),
        item('d', 'audio'),
      ]).map((i) => i.id),
    ).toEqual(['a', 'd']);
  });

  it("reads Live's copy for 'out' in studio mode, Preview's scene for 'edit'", () => {
    const s = {
      studioMode: true,
      activeSceneId: 's1',
      previewSceneId: 's2',
      live: { sceneId: 's1', items: [item('live', 'video')], background: null, take: 1 },
      items: { s1: [item('edited', 'video')], s2: [item('next', 'video')] },
      backgrounds: {},
    };
    expect(groupVideos(s, 'out').map((i) => i.id)).toEqual(['live']);
    expect(groupVideos(s, 'edit').map((i) => i.id)).toEqual(['next']);
    const single = { ...s, studioMode: false };
    expect(groupVideos(single, 'out').map((i) => i.id)).toEqual(['edited']);
    expect(groupVideos(single, 'edit')).toEqual([]);
  });

  it('can include switched-off items (still in the scene)', () => {
    const items = [item('a', 'video', false), item('b', 'audio')];
    expect(videosOf(items).map((i) => i.id)).toEqual(['b']);
    expect(videosOf(items, true).map((i) => i.id)).toEqual(['a', 'b']);
  });
});
