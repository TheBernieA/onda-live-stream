import { describe, expect, it } from 'vitest';
import { DEFAULT_EFFECT } from '../effects/effect';
import type { CameraSceneItem } from '../scenes/sceneItems';
import { followTargets } from './targets';

const cam = (id: string, o: Partial<CameraSceneItem> = {}): CameraSceneItem => ({
  id,
  type: 'camera',
  deviceId: `dev-${id}`,
  name: 'Cam',
  quality: '1080p',
  mirror: true,
  aspect: 0.5625,
  effect: DEFAULT_EFFECT,
  visible: true,
  placement: { anchor: 'center', x: 0, y: 0, size: 1, margin: 0 },
  follow: { on: true, size: 'waist' },
  ...o,
});

const state = (edit: CameraSceneItem[], live: CameraSceneItem[] = []) => ({
  studioMode: true,
  previewSceneId: 'e',
  activeSceneId: 'l',
  items: { e: edit, l: live },
  live: { sceneId: 'l', items: live, background: null, take: 1 },
});

describe('which cameras Follow me runs for', () => {
  it('those with it on and shown, in Edit or on Live, once each', () => {
    const a = cam('a');
    const t = followTargets(state([a, cam('b', { follow: { on: false, size: 'close' } })], [a]));
    expect(t).toEqual([{ deviceId: 'dev-a', quality: '1080p', size: 'waist' }]);
  });

  it('none for a hidden camera, or one saved before Follow me', () => {
    expect(
      followTargets(state([cam('a', { visible: false }), cam('b', { follow: undefined })])),
    ).toEqual([]);
  });

  it('outside studio mode, the scene on air', () => {
    const s = { ...state([], [cam('c')]), studioMode: false, live: null };
    expect(followTargets(s).map((x) => x.deviceId)).toEqual(['dev-c']);
  });
});
