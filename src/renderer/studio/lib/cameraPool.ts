import { useCallback, useEffect, useState } from 'react';
import { LINGER_MS, RefPool, realSchedule, type Schedule } from './refPool';

/**
 * Open cameras, shared. A camera shown in Edit, in Live and in the Cameras panel is opened once
 * (one getUserMedia per camera and quality) and closed a moment after the last view lets go, so
 * switching stages doesn't make it blink off and on.
 */

export const CAMERA_QUALITIES = ['720p', '1080p', '4k'] as const;
export type CameraQuality = (typeof CAMERA_QUALITIES)[number];

const SIZES: Record<CameraQuality, { width: number; height: number }> = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '4k': { width: 3840, height: 2160 },
};

/** What to ask the camera for: this one exactly, at about this size, 30 fps. */
export function cameraConstraints(
  deviceId: string,
  quality: CameraQuality,
): MediaStreamConstraints {
  const { width, height } = SIZES[quality];
  return {
    audio: false,
    video: {
      deviceId: { exact: deviceId },
      width: { ideal: width },
      height: { ideal: height },
      frameRate: { ideal: 30 },
    },
  };
}

export type CameraProblem = 'denied' | 'missing' | 'busy' | 'failed';

/** Why a camera didn't open, from getUserMedia's error. */
export function cameraProblem(err: unknown): CameraProblem {
  const name = err instanceof Error || err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'failed';
}

export interface CameraLease {
  stream: Promise<MediaStream>;
  release: () => void;
}

const stopAll = (stream: Promise<MediaStream>): void => {
  stream.then(
    (s) => {
      for (const t of s.getTracks()) t.stop();
    },
    () => undefined,
  );
};

export class CameraPool {
  private pool: RefPool<Promise<MediaStream>>;

  constructor(
    private readonly getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>,
    schedule: Schedule,
  ) {
    this.pool = new RefPool(stopAll, schedule, LINGER_MS);
  }

  acquire(deviceId: string, quality: CameraQuality): CameraLease {
    const key = `${deviceId}|${quality}`;
    const lease = this.pool.acquire(key, () => {
      const stream = this.getUserMedia(cameraConstraints(deviceId, quality));
      // A camera that failed to open, or was unplugged, is asked again next time.
      stream.then(
        (s) => {
          for (const t of s.getVideoTracks())
            t.addEventListener('ended', () => this.pool.evict(key, stream));
        },
        () => this.pool.evict(key, stream),
      );
      return stream;
    });
    return { stream: lease.value, release: lease.release };
  }

  /** How many cameras are open (for tests). */
  get size(): number {
    return this.pool.size;
  }
}

const pool = new CameraPool((c) => navigator.mediaDevices.getUserMedia(c), realSchedule);

/** A camera from the shared pool outside React (Follow me reads the picture the stages show). */
export const acquireCamera = (deviceId: string, quality: CameraQuality): CameraLease =>
  pool.acquire(deviceId, quality);

/** A camera's live picture for as long as the component shows it. */
export function useCamera(
  deviceId: string | null,
  quality: CameraQuality,
): { stream: MediaStream | null; problem: CameraProblem | null; retry: () => void } {
  const [state, setState] = useState<{ stream: MediaStream | null; problem: CameraProblem | null }>(
    { stream: null, problem: null },
  );
  /** Bumped to ask for the camera again (a "Try again", or devices changed while it was out). */
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  useEffect(() => {
    if (!deviceId) return;
    let alive = true;
    const lease = pool.acquire(deviceId, quality);
    const ended = (): void => {
      if (alive) setState({ stream: null, problem: 'missing' });
    };
    let track: MediaStreamTrack | undefined;
    lease.stream.then(
      (stream) => {
        if (!alive) return;
        track = stream.getVideoTracks()[0];
        track?.addEventListener('ended', ended);
        setState({ stream, problem: null });
      },
      (err: unknown) => {
        if (alive) setState({ stream: null, problem: cameraProblem(err) });
      },
    );
    return () => {
      alive = false;
      track?.removeEventListener('ended', ended);
      lease.release();
      setState({ stream: null, problem: null });
    };
  }, [deviceId, quality, attempt]);

  // While the camera is out, plugging something in (or back in) asks for it again.
  const out = state.problem !== null;
  useEffect(() => {
    if (!out) return;
    navigator.mediaDevices.addEventListener('devicechange', retry);
    return () => navigator.mediaDevices.removeEventListener('devicechange', retry);
  }, [out, retry]);

  return { ...state, retry };
}

/** A camera problem as the creator should read it, with what to do. */
export function describeCameraProblem(p: CameraProblem): { title: string; body: string } {
  switch (p) {
    case 'denied':
      return {
        title: 'Camera access is off',
        body:
          window.onda.platform === 'darwin'
            ? 'Turn Onda on in System Settings › Privacy & Security › Camera, then try again.'
            : 'Turn camera access on in Settings › Privacy & security › Camera, then try again.',
      };
    case 'missing':
      return { title: 'Camera not connected', body: 'Plug it back in, or pick another camera.' };
    case 'busy':
      return {
        title: 'Camera in use',
        body: 'Another app is using it. Close that app (or its camera), then try again.',
      };
    case 'failed':
      return { title: 'Camera didn’t start', body: 'Try again, or pick another camera.' };
  }
}
