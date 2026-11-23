import { useEffect, useState } from 'react';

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

/** How long a camera stays open after its last view closes. */
export const LINGER_MS = 1500;

interface Entry {
  stream: Promise<MediaStream>;
  users: number;
  cancelClose: (() => void) | null;
}

export interface Lease {
  stream: Promise<MediaStream>;
  release: () => void;
}

export class CameraPool {
  private open = new Map<string, Entry>();

  constructor(
    private readonly getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>,
    private readonly schedule: (fn: () => void, ms: number) => () => void,
  ) {}

  acquire(deviceId: string, quality: CameraQuality): Lease {
    const key = `${deviceId}|${quality}`;
    let entry = this.open.get(key);
    if (!entry) {
      const fresh: Entry = {
        stream: this.getUserMedia(cameraConstraints(deviceId, quality)),
        users: 0,
        cancelClose: null,
      };
      entry = fresh;
      this.open.set(key, fresh);
      // A camera that failed to open, or was unplugged, is asked again next time.
      fresh.stream.then(
        (s) => {
          for (const t of s.getVideoTracks())
            t.addEventListener('ended', () => this.forget(key, fresh));
        },
        () => this.forget(key, fresh),
      );
    }
    const e = entry;
    e.users++;
    e.cancelClose?.();
    e.cancelClose = null;
    let released = false;
    return {
      stream: e.stream,
      release: () => {
        if (released) return;
        released = true;
        if (--e.users > 0) return;
        e.cancelClose = this.schedule(() => {
          this.forget(key, e);
          void e.stream.then(
            (s) => {
              for (const t of s.getTracks()) t.stop();
            },
            () => undefined,
          );
        }, LINGER_MS);
      },
    };
  }

  /** How many cameras are open (for tests). */
  get size(): number {
    return this.open.size;
  }

  private forget(key: string, entry: Entry): void {
    if (this.open.get(key) === entry) this.open.delete(key);
  }
}

const pool = new CameraPool(
  (c) => navigator.mediaDevices.getUserMedia(c),
  (fn, ms) => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  },
);

/** A camera's live picture for as long as the component shows it. */
export function useCamera(
  deviceId: string | null,
  quality: CameraQuality,
): { stream: MediaStream | null; problem: CameraProblem | null } {
  const [state, setState] = useState<{ stream: MediaStream | null; problem: CameraProblem | null }>(
    { stream: null, problem: null },
  );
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
  }, [deviceId, quality]);
  return state;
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
