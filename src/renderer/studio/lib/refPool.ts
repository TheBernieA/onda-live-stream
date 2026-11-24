/**
 * Shared, counted resources: the first `acquire` of a key creates it, later ones share it, and
 * it's destroyed a moment after the last `release` (so a view that closes and reopens straight
 * away, as when switching stages, doesn't make it start over). Cameras and camera effects use it.
 */

export type Schedule = (fn: () => void, ms: number) => () => void;

/**
 * How long a shared camera or effect stays after its last view closes: long enough to switch
 * stages (or send to Live) without it starting over.
 */
export const LINGER_MS = 1500;

export const realSchedule: Schedule = (fn, ms) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

interface Entry<V> {
  value: V;
  users: number;
  cancelClose: (() => void) | null;
}

export interface Lease<V> {
  value: V;
  /** Once per lease; a second call does nothing. */
  release: () => void;
}

export class RefPool<V> {
  private open = new Map<string, Entry<V>>();
  private listeners = new Set<() => void>();

  constructor(
    private readonly destroy: (value: V) => void,
    private readonly schedule: Schedule,
    private readonly lingerMs: number,
  ) {}

  acquire(key: string, create: () => V): Lease<V> {
    let entry = this.open.get(key);
    if (!entry) {
      entry = { value: create(), users: 0, cancelClose: null };
      this.open.set(key, entry);
      this.changed();
    }
    const e = entry;
    e.users++;
    e.cancelClose?.();
    e.cancelClose = null;
    let released = false;
    return {
      value: e.value,
      release: () => {
        if (released) return;
        released = true;
        if (--e.users > 0) return;
        e.cancelClose = this.schedule(() => {
          if (this.open.get(key) === e) this.open.delete(key);
          this.destroy(e.value);
          this.changed();
        }, this.lingerMs);
      },
    };
  }

  /**
   * Forget a value now (it failed or ended), so the next acquire creates a fresh one. Leases
   * still holding it keep it until they release.
   */
  evict(key: string, value: V): void {
    if (this.open.get(key)?.value !== value) return;
    this.open.delete(key);
    this.changed();
  }

  /** What's held under a key, without taking a lease. */
  peek(key: string): V | undefined {
    return this.open.get(key)?.value;
  }

  /** Told when a value is created or goes (for useSyncExternalStore). */
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private changed(): void {
    for (const fn of this.listeners) fn();
  }

  get size(): number {
    return this.open.size;
  }
}
