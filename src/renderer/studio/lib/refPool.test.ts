import { describe, expect, it } from 'vitest';
import { RefPool } from './refPool';

function setup() {
  const timers: (() => void)[] = [];
  const destroyed: string[] = [];
  const pool = new RefPool<string>(
    (v) => destroyed.push(v),
    (fn) => {
      timers.push(fn);
      return () => timers.splice(timers.indexOf(fn), 1);
    },
    1000,
  );
  return { pool, timers, destroyed };
}

describe('RefPool', () => {
  it('shares a value per key and destroys it after the last release lingers', () => {
    const { pool, timers, destroyed } = setup();
    let made = 0;
    const a = pool.acquire('k', () => `v${++made}`);
    const b = pool.acquire('k', () => `v${++made}`);
    expect([a.value, b.value, made]).toEqual(['v1', 'v1', 1]);
    a.release();
    b.release();
    expect(pool.peek('k')).toBe('v1');
    timers[0]?.();
    expect(destroyed).toEqual(['v1']);
    expect(pool.peek('k')).toBeUndefined();
  });

  it('tells subscribers when values come and go', () => {
    const { pool, timers } = setup();
    let changes = 0;
    pool.subscribe(() => changes++);
    const lease = pool.acquire('k', () => 'v');
    pool.acquire('k', () => 'other').release(); // shared: no change
    expect(changes).toBe(1);
    lease.release();
    timers[0]?.();
    expect(changes).toBe(2);
    pool.acquire('k', () => 'v2');
    pool.evict('k', 'v2');
    expect(changes).toBe(4);
  });
});
