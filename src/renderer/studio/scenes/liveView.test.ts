import { describe, expect, it } from 'vitest';
import { TEXT_STYLE_DEFAULTS, type TextSceneItem } from './sceneItems';
import {
  addToLive,
  putOnLive,
  isOnAir,
  livePut,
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

  it('repeat (from the media bar) reaches Live at once', () => {
    const clip = { ...text('1'), type: 'media', loop: false } as never;
    const live = { sceneId: 'a', items: [clip], background: null, take: 1 };
    expect(followFact(live, 'a', '1', { loop: true })?.items[0]).toMatchObject({ loop: true });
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

describe('one item to Live', () => {
  it('replaces it where it is, or adds it in front; lock and names follow at once', () => {
    const live = captureLive('a', { a: [text('1'), text('2')] }, {}, 1);
    const changed = { ...text('1'), title: 'new' };
    expect(putOnLive(live, 'a', changed)?.items.map((i) => (i as TextSceneItem).title)).toEqual([
      'new',
      text('2').title,
    ]);
    expect(putOnLive(live, 'a', text('3'))?.items.map((i) => i.id)).toEqual(['1', '2', '3']);
    expect(putOnLive(live, 'b', text('3'))).toBe(live);
    expect(followFact(live, 'a', '1', { locked: true })?.items[0]?.locked).toBe(true);
    expect(followFact(live, 'a', '1', { label: 'Intro', title: 'x' })).toBe(live);
  });
});

describe('an item on Live', () => {
  it('tallies what viewers see and says what putting it on Live would do', () => {
    const items = { a: [text('1'), { ...text('2'), visible: false }, text('3')] };
    const live = captureLive('a', { a: [text('1'), { ...text('2'), visible: false }] }, {}, 1);
    const s = { studioMode: true, activeSceneId: 'a', live, items };
    expect(isOnAir(s, 'a', '1')).toBe(true);
    expect(isOnAir(s, 'a', '2')).toBe(false);
    expect(isOnAir(s, 'a', '3')).toBe(false);
    expect(livePut(s, 'a', '1')).toBeNull();
    expect(livePut(s, 'a', '3')).toBe('add');
    const edited = { ...s, items: { a: [{ ...text('1'), title: 'x' }] } };
    expect(livePut(edited, 'a', '1')).toBe('update');
    expect(livePut(s, 'b', '1')).toBeNull();
    // Outside studio mode the scene on air is what viewers see.
    const single = { studioMode: false, activeSceneId: 'a', live: null, items };
    expect(isOnAir(single, 'a', '3')).toBe(true);
    expect(livePut(single, 'a', '3')).toBeNull();
  });
});
