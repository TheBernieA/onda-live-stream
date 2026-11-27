import { describe, expect, it } from 'vitest';
import {
  clampView,
  DigitalFollow,
  FRAMING,
  frameFor,
  personFromLandmarks,
  PersonLock,
  type Landmark,
  type Person,
} from './framing';

/** A person standing at (x, eyeY), this tall in the picture (eyes to shoulders = 0.18 × height). */
function person(x: number, eyeY = 0.3, height = 0.6, facing: -1 | 0 | 1 = 0): Person {
  const shoulder = height * 0.18;
  return {
    box: { x: x - height * 0.15, y: eyeY - height * 0.08, w: height * 0.3, h: height },
    core: { x: x - height * 0.1, y: eyeY - height * 0.05, w: height * 0.2, h: height * 0.5 },
    eye: { x, y: eyeY },
    shoulder,
    facing,
  };
}

/** Landmarks for a standing person, as MediaPipe gives them. */
function landmarks(x: number, noseShift = 0): Landmark[] {
  const l: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  const at = (i: number, px: number, py: number) => (l[i] = { x: px, y: py, visibility: 0.9 });
  at(0, x + noseShift, 0.32);
  at(2, x - 0.01, 0.3);
  at(5, x + 0.01, 0.3);
  at(11, x - 0.05, 0.42);
  at(12, x + 0.05, 0.42);
  at(23, x - 0.04, 0.62);
  at(24, x + 0.04, 0.62);
  at(27, x - 0.03, 0.9);
  at(28, x + 0.03, 0.9);
  return l;
}

describe('a person from body landmarks', () => {
  it('eyes, size and outline; facing from the nose', () => {
    const p = personFromLandmarks(landmarks(0.4));
    expect(p?.eye).toEqual({ x: 0.4, y: 0.3 });
    expect(p?.shoulder).toBeCloseTo(0.12, 5);
    expect(p?.box.h).toBeCloseTo(0.6, 5);
    expect(p?.facing).toBe(0);
    expect(personFromLandmarks(landmarks(0.4, 0.05))?.facing).toBe(1);
    expect(personFromLandmarks(landmarks(0.4, -0.05))?.facing).toBe(-1);
  });

  it('a shape that isn’t upright (eyes under the shoulders, hips over them) is nobody', () => {
    // As measured on a car's wheel: eyes 0.72, shoulders 0.70, hips 0.60.
    const l = landmarks(0.5).map((p, i) =>
      i === 2 || i === 5
        ? { ...p, y: 0.72 }
        : i === 11 || i === 12
          ? { ...p, y: 0.7 }
          : i === 23 || i === 24
            ? { ...p, y: 0.6 }
            : p,
    );
    expect(personFromLandmarks(l)).toBeNull();
    const folded = landmarks(0.5).map((p, i) => (i === 23 || i === 24 ? { ...p, y: 0.41 } : p));
    expect(personFromLandmarks(folded)).toBeNull();
  });

  it('no eyes or shoulders seen: nobody', () => {
    const l = landmarks(0.5).map((p, i) => (i === 11 || i === 12 ? { ...p, visibility: 0.1 } : p));
    expect(personFromLandmarks(l)).toBeNull();
  });
});

describe('keeping to one person', () => {
  it('starts on the one clicked, or the one nearest the middle', () => {
    const a = person(0.2);
    const b = person(0.55);
    expect(new PersonLock().start([a, b])).toBe(b);
    expect(new PersonLock().start([a, b], { x: 0.2, y: 0.5 })).toBe(a);
  });

  it('follows them as they walk, and doesn’t jump to someone across the stage', () => {
    const lock = new PersonLock();
    lock.start([person(0.3)]);
    let t = 0;
    for (let x = 0.3; x < 0.6; x += 0.01) {
      t += 66;
      expect(lock.next([person(x), person(0.9)], t)?.eye.x).toBeCloseTo(x, 5);
    }
    // They leave: the one across the stage is not taken instead.
    t += 66;
    expect(lock.next([person(0.05)], t)).toBeNull();
    expect(lock.lost(t + 600)).toBe(true);
    // Back near where they were: found again.
    expect(lock.next([person(0.6)], t + 700)?.eye.x).toBeCloseTo(0.6, 5);
  });
});

describe('framing', () => {
  it('waist up: eyes on the eye line, sized by eyes to shoulders', () => {
    const p = person(0.5, 0.3, 0.6);
    const v = frameFor(p, 'waist', 4);
    expect(v.zoom).toBeCloseTo(FRAMING.waist.scale / (0.6 * 0.18), 5);
    // Eyes sit eyeLine down from the frame's top.
    const top = v.y - 0.5 / v.zoom;
    expect((p.eye.y - top) * v.zoom).toBeCloseTo(FRAMING.waist.eyeLine, 3);
  });

  it('lead room on the side they face; never past the picture’s edge', () => {
    const right = frameFor(person(0.5, 0.3, 0.6, 1), 'waist', 4);
    const left = frameFor(person(0.5, 0.3, 0.6, -1), 'waist', 4);
    expect(right.x).toBeGreaterThan(0.5);
    expect(left.x).toBeLessThan(0.5);
    const edge = frameFor(person(0.02), 'close', 4);
    expect(edge.x - 0.5 / edge.zoom).toBeGreaterThanOrEqual(0);
    expect(clampView({ x: 0, y: 1, zoom: 9 }, 3)).toEqual({ x: 1 / 6, y: 5 / 6, zoom: 3 });
  });
});

/** Where the eyes are inside a digital frame (0–1 of the frame). */
const inFrame = (p: Person, v: { x: number; y: number; zoom: number }) => ({
  x: (p.eye.x - (v.x - 0.5 / v.zoom)) * v.zoom,
  y: (p.eye.y - (v.y - 0.5 / v.zoom)) * v.zoom,
});

describe('digital follow', () => {
  it('a small sway doesn’t move the shot (dead zone)', () => {
    const f = new DigitalFollow('waist', 4);
    let t = 0;
    for (let i = 0; i < 60; i++) f.next(person(0.5), (t += 66));
    const settled = f.current;
    for (let i = 0; i < 30; i++) f.next(person(0.5 + (i % 2 ? 0.004 : -0.004)), (t += 66));
    expect(f.current.x).toBeCloseTo(settled.x, 4);
  });

  it('keeps someone walking across the stage in the frame, and settles on their mark', () => {
    const f = new DigitalFollow('waist', 4);
    let t = 0;
    for (let i = 0; i < 40; i++) f.next(person(0.25), (t += 66));
    let worst = 0;
    // Walking at a fifth of the picture a second.
    for (let x = 0.25; x <= 0.75; x += 0.2 / 15) {
      const p = person(x);
      const e = inFrame(p, f.next(p, (t += 66)));
      worst = Math.max(worst, Math.abs(e.x - 0.5));
    }
    expect(worst).toBeLessThan(0.45); // never out of the frame
    for (let i = 0; i < 60; i++) f.next(person(0.75), (t += 66));
    expect(Math.abs(inFrame(person(0.75), f.current).x - 0.5)).toBeLessThan(
      FRAMING.waist.deadX + 0.02,
    );
  });

  it('a new size reframes; a person coming nearer is held at their size, slowly', () => {
    const f = new DigitalFollow('waist', 4);
    let t = 0;
    for (let i = 0; i < 60; i++) f.next(person(0.5, 0.3, 0.6), (t += 66));
    const waist = f.current.zoom;
    f.setSize('full');
    for (let i = 0; i < 60; i++) f.next(person(0.5, 0.3, 0.6), (t += 66));
    expect(f.current.zoom).toBeLessThan(waist);
    // Nothing changes for a moment when they look a little bigger…
    f.setSize('waist');
    for (let i = 0; i < 60; i++) f.next(person(0.5, 0.3, 0.6), (t += 66));
    const held = f.current.zoom;
    f.next(person(0.5, 0.3, 0.9), (t += 66));
    expect(f.current.zoom).toBeCloseTo(held, 5);
    // …but held a while, the zoom follows.
    for (let i = 0; i < 90; i++) f.next(person(0.5, 0.3, 0.9), (t += 66));
    expect(f.current.zoom).toBeLessThan(held);
  });

  it('nobody seen: the shot holds still', () => {
    const f = new DigitalFollow('waist', 4);
    let t = 0;
    for (let i = 0; i < 30; i++) f.next(person(0.4), (t += 66));
    const v = f.current;
    expect(f.next(null, t + 66)).toEqual(v);
  });
});
