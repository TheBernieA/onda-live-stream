import { describe, expect, it } from 'vitest';
import { cameraConstraints, cameraProblem, CameraPool } from './cameraPool';
import { LINGER_MS } from './refPool';

/** A camera stream stand-in: tracks that can be stopped or "unplugged". */
function fakeStream() {
  const listeners: (() => void)[] = [];
  let stopped = false;
  const track = {
    stop: () => (stopped = true),
    addEventListener: (_: string, fn: () => void) => listeners.push(fn),
  };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  return {
    stream: stream as unknown as MediaStream,
    stopped: () => stopped,
    unplug: () => listeners.forEach((fn) => fn()),
  };
}

function setup(fail?: DOMException) {
  const opened: MediaStreamConstraints[] = [];
  const streams: ReturnType<typeof fakeStream>[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const pool = new CameraPool(
    (c) => {
      opened.push(c);
      if (fail) return Promise.reject(fail);
      const s = fakeStream();
      streams.push(s);
      return Promise.resolve(s.stream);
    },
    (fn, ms) => {
      const t = { fn, ms };
      timers.push(t);
      return () => timers.splice(timers.indexOf(t), 1);
    },
  );
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { pool, opened, streams, timers, flush };
}

describe('CameraPool', () => {
  it('opens a camera once for every view of it', async () => {
    const t = setup();
    const a = t.pool.acquire('cam1', '1080p');
    const b = t.pool.acquire('cam1', '1080p');
    expect(await a.stream).toBe(await b.stream);
    expect(t.opened).toHaveLength(1);
    t.pool.acquire('cam1', '720p');
    expect(t.opened).toHaveLength(2);
  });

  it('closes it a moment after the last view lets go, unless a view comes back', async () => {
    const t = setup();
    const a = t.pool.acquire('cam1', '1080p');
    await a.stream;
    a.release();
    a.release(); // a second release changes nothing
    expect(t.timers.map((x) => x.ms)).toEqual([LINGER_MS]);
    const b = t.pool.acquire('cam1', '1080p'); // back before it closed
    expect(t.timers).toHaveLength(0);
    b.release();
    t.timers[0]?.fn();
    await t.flush();
    expect(t.streams[0]?.stopped()).toBe(true);
    expect(t.pool.size).toBe(0);
  });

  it('asks again after a failure or an unplug', async () => {
    const denied = setup(new DOMException('no', 'NotAllowedError'));
    await denied.pool.acquire('cam1', '1080p').stream.catch(() => undefined);
    await denied.flush();
    expect(denied.pool.size).toBe(0);

    const t = setup();
    await t.pool.acquire('cam1', '1080p').stream;
    await t.flush();
    t.streams[0]?.unplug();
    expect(t.pool.size).toBe(0);
  });
});

describe('cameraConstraints / cameraProblem', () => {
  it('asks for that camera at about the chosen size', () => {
    expect(cameraConstraints('cam1', '720p')).toEqual({
      audio: false,
      video: {
        deviceId: { exact: 'cam1' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
    });
  });

  it('names why a camera didn’t open', () => {
    const e = (name: string) => new DOMException('', name);
    expect(cameraProblem(e('NotAllowedError'))).toBe('denied');
    expect(cameraProblem(e('NotFoundError'))).toBe('missing');
    expect(cameraProblem(e('NotReadableError'))).toBe('busy');
    expect(cameraProblem(new Error('x'))).toBe('failed');
  });
});
