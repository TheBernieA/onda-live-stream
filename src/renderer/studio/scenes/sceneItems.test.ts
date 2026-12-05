import { describe, expect, it } from 'vitest';
import {
  addItem,
  dropScene,
  duplicateItem,
  lowerItem,
  moveItem,
  freeCorner,
  raiseItem,
  removeItem,
  removeMedia,
  SceneItemSchema,
  updateItem,
  type MediaSceneItem,
  type TextSceneItem,
  TEXT_STYLE_DEFAULTS,
} from './sceneItems';

const place = { anchor: 'top-right' as const, x: 0, y: 0, size: 0.3, margin: 0.025 };
const pic: MediaSceneItem = {
  id: 'p',
  type: 'media',
  mediaId: 'm1',
  kind: 'image',
  name: 'Banner.png',
  aspect: 0.5,
  loop: true,
  muted: false,
  placement: place,
  visible: true,
};
const txt: TextSceneItem = {
  id: 't',
  type: 'text',
  template: 'ticker',
  title: 'Hello',
  subtitle: 'LIVE',
  accent: '',
  speed: 1,
  ...TEXT_STYLE_DEFAULTS,
  placement: place,
  visible: true,
};

describe('scene items', () => {
  it('adds, updates, raises and removes items per scene', () => {
    let s = addItem({}, 'a', pic);
    s = addItem(s, 'a', txt);
    expect(s.a?.map((i) => i.id)).toEqual(['p', 't']);
    s = updateItem(s, 'a', 't', { visible: false });
    expect(s.a?.[1]?.visible).toBe(false);
    s = raiseItem(s, 'a', 'p');
    expect(s.a?.map((i) => i.id)).toEqual(['t', 'p']);
    s = removeItem(s, 'a', 't');
    expect(s.a?.map((i) => i.id)).toEqual(['p']);
    expect(updateItem(s, 'nope', 'p', {})).toBe(s);
  });

  it('a file removed from the library leaves every scene', () => {
    const s = addItem(addItem(addItem({}, 'a', pic), 'b', { ...pic, id: 'p2' }), 'b', txt);
    const r = removeMedia(s, 'm1');
    expect(r.a).toEqual([]);
    expect(r.b?.map((i) => i.id)).toEqual(['t']);
  });

  it('a deleted scene takes its items with it', () => {
    expect(dropScene(addItem({}, 'a', pic), 'a')).toEqual({});
  });

  it('checks saved items', () => {
    expect(SceneItemSchema.safeParse(txt).success).toBe(true);
    expect(SceneItemSchema.safeParse({ ...txt, template: 'nope' }).success).toBe(false);
    expect(SceneItemSchema.safeParse({ ...pic, kind: 'audio' }).success).toBe(true);
    expect(SceneItemSchema.safeParse({ ...pic, kind: 'sound' }).success).toBe(false);
  });
});

describe('where new media goes', () => {
  it('takes the first free corner, top right first', () => {
    expect(freeCorner([])).toBe('top-right');
    expect(freeCorner([pic])).toBe('top-left');
    const two = [pic, { ...pic, id: 'p2', placement: { ...place, anchor: 'top-left' as const } }];
    expect(freeCorner(two)).toBe('bottom-right');
  });

  it('ignores hidden media and text', () => {
    expect(freeCorner([{ ...pic, visible: false }, txt])).toBe('top-right');
  });

  describe('text items from an older save', () => {
    it('load with the new style fields at their defaults', () => {
      const old = {
        id: 't1',
        type: 'text',
        template: 'title',
        title: 'Starting soon',
        subtitle: '',
        accent: '',
        speed: 1,
        visible: true,
        placement: place,
      };
      const parsed = SceneItemSchema.parse(old);
      expect(parsed).toMatchObject(TEXT_STYLE_DEFAULTS);
    });
  });
});

describe('ordering and copies', () => {
  const a = { ...pic, id: 'a' };
  const b = { ...pic, id: 'b' };
  const c = { ...txt, id: 'c' };
  const all = { s: [a, b, c] };
  const ids = (x: Record<string, { id: string }[]>): string[] => (x.s ?? []).map((i) => i.id);

  it('moves an item to a place in the back-to-front order', () => {
    expect(ids(moveItem(all, 's', 'c', 0))).toEqual(['c', 'a', 'b']);
    expect(ids(moveItem(all, 's', 'a', 9))).toEqual(['b', 'c', 'a']);
    expect(moveItem(all, 's', 'b', 1)).toBe(all);
    expect(moveItem(all, 's', 'nope', 0)).toBe(all);
  });

  it('sends an item to the back', () => {
    expect(ids(lowerItem(all, 's', 'c'))).toEqual(['c', 'a', 'b']);
  });

  it('copies an item just in front of it, nudged when placed freely', () => {
    const free = { ...pic, id: 'f', placement: { ...place, anchor: null, x: 0.2, y: 0.99 } };
    const next = duplicateItem({ s: [free, b] }, 's', 'f', 'f2');
    expect(ids(next)).toEqual(['f', 'f2', 'b']);
    expect(next.s?.[1]?.placement).toMatchObject({ x: 0.23, y: 1 });
    // Pinned: the same spot.
    expect(duplicateItem(all, 's', 'a', 'a2').s?.[1]?.placement).toEqual(place);
  });

  it('loads items saved before lock and names', () => {
    const r = SceneItemSchema.safeParse(pic);
    expect(r.success && r.data.locked).toBeFalsy();
    expect(SceneItemSchema.safeParse({ ...pic, locked: true, label: 'Intro' }).success).toBe(true);
  });
});
