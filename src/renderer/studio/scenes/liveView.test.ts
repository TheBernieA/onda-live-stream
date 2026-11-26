import { describe, expect, it } from 'vitest';
import { TEXT_STYLE_DEFAULTS, type TextSceneItem } from './sceneItems';
import {
  addToLive,
  captureLive,
  followFact,
  hasUnsentChanges,
  liveWithoutMedia,
  stageContent,
} from './liveView';

const text = (id: string, title = 'Hi'): TextSceneItem => ({
  id,
  type: 'text',
  template: 'title',
  title,
  subtitle: '',
  accent: '',
  speed: 1,
  ...TEXT_STYLE_DEFAULTS,
  visible: true,
  placement: { anchor: 'center', x: 0, y: 0, size: 0.5, margin: 0 },
});

describe('live view', () => {
  it('Live keeps its copy while Edit changes the same scene', () => {
    const items = { a: [text('1')] };
    const live = captureLive('a', items, {}, 1);
    const edited = { a: [text('1', 'Changed'), text('2')] };
    const s = {
      live,
      items: edited,
      backgrounds: { a: { kind: 'preset', id: 'aurora' } as const },
    };
    expect(stageContent(s, 'a', true).items?.map((i) => i.id)).toEqual(['1']);
    expect(stageContent(s, 'a', true).background).toBeUndefined();
    expect(stageContent(s, 'a', false).items?.length).toBe(2);
    expect(hasUnsentChanges(live, 'a', edited, s.backgrounds)).toBe(true);
    expect(
      hasUnsentChanges(captureLive('a', edited, s.backgrounds, 2), 'a', edited, s.backgrounds),
    ).toBe(false);
  });

  it('without a copy (studio mode off), Live shows the scene itself', () => {
    const s = { live: null, items: { a: [text('1')] }, backgrounds: {} };
    expect(stageContent(s, 'a', true).items?.length).toBe(1);
    expect(hasUnsentChanges(null, 'a', s.items, {})).toBe(false);
  });

  it('another scene in Edit counts as unsent', () => {
    expect(hasUnsentChanges(captureLive('a', {}, {}, 1), 'b', {}, {})).toBe(true);
  });

  it('"Go live" items and learned shapes show on Live at once; edits wait', () => {
    let live = captureLive('a', { a: [text('1')] }, {}, 1);
    live = addToLive(live, 'a', text('2')) ?? live;
    expect(live.items.map((i) => i.id)).toEqual(['1', '2']);
    expect(addToLive(live, 'b', text('3'))).toBe(live);
    const cam = { ...text('1'), aspect: 0.5 } as unknown as TextSceneItem;
    expect(followFact(live, 'a', '1', { title: 'x' })).toBe(live);
    expect(
      followFact({ ...live, items: [cam] }, 'a', '1', { aspect: 0.75 })?.items[0],
    ).toMatchObject({ aspect: 0.75 });
  });

  it('a removed file leaves Live too', () => {
    const live = {
      sceneId: 'a',
      items: [{ ...text('1'), type: 'media', mediaId: 'm' } as never, text('2')],
      background: { kind: 'media', mediaId: 'm' } as const,
      take: 1,
    };
    const next = liveWithoutMedia(live, 'm');
    expect(next?.items.map((i) => i.id)).toEqual(['2']);
    expect(next?.background).toBeNull();
  });
});
