import { create } from 'zustand';
import type { CameraView } from '../follow/framing';

/** What Follow me is doing with a camera (for its toolbar and Sources row). */
export type FollowStatus = 'starting' | 'following' | 'lost' | 'failed';

interface CameraViewsState {
  /**
   * Each followed camera's framing, by device id: decided in the studio window (follow/runner.ts),
   * sent to the stream window (program feed, part 'views'), shown on every stage that shows the
   * camera. Absent: the whole picture. Not saved.
   */
  views: Readonly<Record<string, CameraView>>;
  /** How following each camera is going (studio only). */
  status: Readonly<Record<string, FollowStatus>>;
}

export const useCameraViewsStore = create<CameraViewsState>()(() => ({ views: {}, status: {} }));

/** A copy of a record without one key. */
const without = <V>(r: Readonly<Record<string, V>>, key: string): Record<string, V> =>
  Object.fromEntries(Object.entries(r).filter(([k]) => k !== key));

/** A camera's framing now, or a removal (the whole picture again). */
export function setCameraView(deviceId: string, view: CameraView | null): void {
  useCameraViewsStore.setState((s) => {
    if (view === null) {
      if (!(deviceId in s.views)) return s;
      return { views: without(s.views, deviceId) };
    }
    return { views: { ...s.views, [deviceId]: view } };
  });
}

export function setFollowStatus(deviceId: string, status: FollowStatus | null): void {
  useCameraViewsStore.setState((s) => {
    if (status === null) return deviceId in s.status ? { status: without(s.status, deviceId) } : s;
    return s.status[deviceId] === status ? s : { status: { ...s.status, [deviceId]: status } };
  });
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses, so reload the page instead.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
