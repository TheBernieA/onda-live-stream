import { describe, expect, it } from 'vitest';
import { cameraItem, cameraOnOpen } from './cameraItem';
import { FULL_FRAME } from './sceneItems';

const saved = { deviceId: 'cam-b', quality: '1080p' as const, mirror: true };
const cams = [
  { deviceId: 'cam-a', label: 'FaceTime HD' },
  { deviceId: 'cam-b', label: 'Studio cam' },
];

describe('cameraOnOpen', () => {
  it('shows the saved camera, filling an empty scene', () => {
    const item = cameraOnOpen(cams, saved, []);
    expect(item).toMatchObject({ deviceId: 'cam-b', name: 'Studio cam', mirror: true });
    expect(item?.placement).toEqual(FULL_FRAME);
  });

  it('falls back to the first camera when the saved one is unplugged', () => {
    expect(cameraOnOpen(cams, { ...saved, deviceId: 'gone' }, [])?.deviceId).toBe('cam-a');
  });

  it('adds nothing when the scene already has a camera, or there is none', () => {
    const existing = cameraOnOpen(cams, saved, []);
    expect(cameraOnOpen(cams, saved, existing ? [existing] : [])).toBeNull();
    expect(cameraOnOpen([], saved, [])).toBeNull();
  });

  it('beside other pictures it takes a free corner', () => {
    const other = cameraItem([], { deviceId: 'x', name: 'x', quality: '720p', mirror: false });
    const second = cameraItem([other], {
      deviceId: 'y',
      name: 'y',
      quality: '720p',
      mirror: false,
    });
    expect(second.placement.anchor).toBe('top-right');
    expect(second.placement.size).toBeLessThan(1);
  });
});
