import { acquireCamera, type CameraLease } from '../lib/cameraPool';
import { setCameraView, setFollowStatus } from '../state/cameraViews';
import { useReliefStore } from '../state/relief';
import { useStudioStore } from '../state/studio';
import { detectPeople, prepareDetector } from './detector';
import { DigitalFollow, PersonLock, type CameraView, type ShotSize } from './framing';
import { followTargets, MAX_ZOOM, type FollowTarget } from './targets';
import { sameView } from './view';

/**
 * Follow me, in the studio window only: for each camera it's on for, look for the person about
 * 8 times a second (MediaPipe's pose model, lite, on the GPU), keep to one person (PersonLock)
 * and frame them (DigitalFollow). The framing goes to the cameraViews store, which every stage
 * reads and the program feed sends to the stream window; there it's only a CSS transform, so the
 * stream window, the encoder and the upload do no extra work.
 *
 * The cost stays here, and it's kept small: the camera picture is the one the stages already
 * have open (the shared pool: no second capture), the model loads only when Follow me is first
 * switched on, and while the computer struggles with the stream (relief) it looks half as often.
 */

/** Between looks at the picture (about 8 a second): enough for a person walking. */
export const FOLLOW_EVERY_MS = 125;
/** While the computer is struggling with the stream: half as often. */
export const EASED_EVERY_MS = 250;

class Follower {
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly lease: CameraLease;
  private readonly video = document.createElement('video');
  private readonly lock = new PersonLock();
  private readonly frame: DigitalFollow;
  private started = false;
  private sent: CameraView | undefined;
  private shotSize: ShotSize;

  constructor(readonly target: FollowTarget) {
    this.shotSize = target.size;
    this.frame = new DigitalFollow(target.size, MAX_ZOOM[target.quality]);
    this.video.muted = true;
    this.video.playsInline = true;
    setFollowStatus(target.deviceId, 'starting');
    this.lease = acquireCamera(target.deviceId, target.quality);
    void this.begin();
  }

  private async begin(): Promise<void> {
    try {
      const [stream] = await Promise.all([this.lease.stream, prepareDetector()]);
      if (this.stopped) return;
      this.video.srcObject = stream;
      await this.video.play().catch(() => undefined);
      this.tick();
    } catch (err) {
      if (this.stopped) return;
      console.warn('Follow me could not start', err);
      setFollowStatus(this.target.deviceId, 'failed');
    }
  }

  get size(): ShotSize {
    return this.shotSize;
  }

  /** Reframe at another shot size (Close, Waist, Full), gliding there. */
  setSize(size: ShotSize): void {
    this.shotSize = size;
    this.frame.setSize(size);
  }

  private tick(): void {
    if (this.stopped) return;
    const began = performance.now();
    void detectPeople(this.video).then(
      (people) => {
        if (this.stopped) return;
        const now = performance.now();
        if (!this.started && people.length) this.started = this.lock.start(people) !== null;
        const person = this.started ? this.lock.next(people, now) : null;
        const view = this.frame.next(person, now);
        // Only real changes travel (a still person sends nothing to the stream window).
        if (!sameView(view, this.sent)) {
          this.sent = view;
          setCameraView(this.target.deviceId, view);
        }
        setFollowStatus(
          this.target.deviceId,
          !this.started ? 'starting' : person || !this.lock.lost(now) ? 'following' : 'lost',
        );
        const every = useReliefStore.getState().active ? EASED_EVERY_MS : FOLLOW_EVERY_MS;
        const spent = performance.now() - began;
        this.timer = setTimeout(() => this.tick(), Math.max(10, every - spent));
      },
      (err: unknown) => {
        if (this.stopped) return;
        console.warn('Follow me stopped looking', err);
        setFollowStatus(this.target.deviceId, 'failed');
      },
    );
  }

  /** Stop: the camera goes back to the whole picture (the stages glide back). */
  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.video.srcObject = null;
    this.lease.release();
    setCameraView(this.target.deviceId, null);
    setFollowStatus(this.target.deviceId, null);
  }
}

/**
 * Keeps one Follower per camera Follow me is on for, as scenes and items change (App starts it
 * for the studio window's life; the stream window never does). Returns the stop.
 */
export function startFollowRunner(): () => void {
  const followers = new Map<string, Follower>();
  const sync = (): void => {
    const wanted = followTargets(useStudioStore.getState());
    const byDevice = new Map(wanted.map((t) => [t.deviceId, t]));
    for (const [id, f] of followers) {
      const t = byDevice.get(id);
      // Gone, or opened at another quality (a different picture, a different zoom limit).
      if (!t || t.quality !== f.target.quality) {
        f.stop();
        followers.delete(id);
      }
    }
    for (const t of wanted) {
      const f = followers.get(t.deviceId);
      if (!f) followers.set(t.deviceId, new Follower(t));
      else if (f.size !== t.size) f.setSize(t.size);
    }
  };
  sync();
  const unsubscribe = useStudioStore.subscribe(sync);
  return () => {
    unsubscribe();
    for (const f of followers.values()) f.stop();
    followers.clear();
  };
}
