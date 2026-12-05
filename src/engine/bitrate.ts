/**
 * Adaptive bitrate: keeps the stream within what the upload can carry, so it stays live instead
 * of falling further and further behind (what OBS calls dynamic bitrate).
 *
 * Fed once a second with how far behind live the stream is leaving this computer and the
 * bitrate actually being sent. It works from the rate the encoder is set to and how fast the
 * delay grows, never from one second's byte count: that reads low exactly when it matters (a
 * still picture sends far under its rate; mid-dip the feed holds frames back).
 *
 * - A real dip (behind twice in a row, far behind, or the delay climbing fast) lowers the rate:
 *   ×0.75, or ×0.6 when the delay climbs ≥ 0.5 s per second; again every few seconds while it's
 *   still behind and not draining. A single short spike changes nothing.
 * - Choking within a while of raising the rate means the raise was too much: climbing back stops
 *   at the rate before it for five minutes, then creeps above in small steps. Choking at a rate
 *   held for a while is the network dipping: it lowers to drain, then climbs back to that rate.
 *   Measured on a home upload of ~2.8 Mb/s: the old rule (60 % of one byte count, no ceiling)
 *   ran a sawtooth between 500 and 3500 kb/s every two minutes; this settles under the upload.
 * - A backlog that keeps growing after lowering, or drains too slowly to clear soon, is thrown
 *   away by reconnecting (a reconnect is a visible break; a viewer far behind is worse).
 */
interface BitrateSample {
  /** How far behind live the stream leaves this computer (ms). */
  delayMs: number;
  /** Bitrate actually sent over the last second (video, kb/s); 0 when not known. */
  sentKbps: number;
  /** When (ms, any clock). */
  at: number;
}

type BitrateAction =
  { kind: 'set'; kbps: number; reason: 'congested' | 'recovered' } | { kind: 'reconnect' } | null;

/** Behind by more than this: the upload isn't keeping up. */
const CONGESTED_MS = 1200;
/** Behind by more than this at once: no need to wait for a second reading. */
const FAR_BEHIND_MS = 2000;
/** The delay climbing this fast (ms per ms): a real dip, not a spike. */
const GROWING = 0.4;
/** Climbing this fast: the upload carries well under half of what's sent; cut deeper. */
const GROWING_FAST = 0.5;
/** Live again: behind by less than this. */
const CLEAR_MS = 500;
/** Lower to this share of the set rate (a mild dip, a fast one). */
const DOWN = 0.75;
const DOWN_FAST = 0.6;
/** Behind by more than this for RECONNECT_READINGS readings, not draining: reconnect. */
const RECONNECT_MS = 3000;
const RECONNECT_READINGS = 3;
/** Draining counts only when it would clear the delay within this long. */
const CLEAR_WITHIN_MS = 15_000;
/** Raise by this much at a time, after this long steady and this long since the last change. */
const UP = 1.15;
const STEADY_MS = 10_000;
const SETTLE_MS = 4000;
/** Choking within this long of a raise: the raise was too much. */
const TRIAL_MS = 45_000;
/** Climbing back stops at the rate that held, for this long. */
const CEILING_MS = 5 * 60_000;
/** A raise that choked makes climbing past that rate careful for this long. */
const REPEAT_MS = 10 * 60_000;
/** Above a rate that choked lately, climb only this share of the target per PROBE_MS steady. */
const PROBE = 0.05;
const PROBE_MS = 30_000;
/** Readings further apart than this don't give a growth rate. */
const GAP_MS = 2500;
/** Never reconnect more often than this. */
const RECONNECT_GAP_MS = 45_000;
/** Held at or under this share of the target for this long: the upload is too slow for this
 *  picture size (a smaller one would look better at the rate it carries). */
const STARVED = 0.5;
const STARVED_MS = 30_000;

/** The lowest a target's bitrate goes: 12 % of it, at least 500 kb/s. */
const floorOf = (target: number): number => Math.max(500, Math.round(target * 0.12));

export class BitrateController {
  private kbps: number;
  private lastChange = -Infinity;
  private clearSince: number | null = null;
  private lastReconnect = -Infinity;
  /** The last reading and the one before (for growth and draining). */
  private prev: { delayMs: number; at: number } | null = null;
  private prev2: { delayMs: number; at: number } | null = null;
  /** In a dip (from the first late reading until the stream is live again), and its cuts. */
  private congested = false;
  private cuts = 0;
  /** Readings in a row behind by more than RECONNECT_MS. */
  private farReadings = 0;
  /** Climbing back stops here until `ceilingUntil`. */
  private ceiling = Infinity;
  private ceilingUntil = -Infinity;
  /** The last raise: when, and the rate before it (what held). */
  private raisedAt = -Infinity;
  private beforeRaise = 0;
  /** A rate a raise choked at, and when (probing near it goes slowly for a while). */
  private failRate = Infinity;
  private failAt = -Infinity;
  private lowSince: number | null = null;

  /** Never below this (the picture turns to mush); follows the target unless given. */
  private floor: number;

  constructor(
    /** The bitrate the performance mode asks for: never above it. */
    private target: number,
    private readonly fixedFloor?: number,
  ) {
    this.kbps = target;
    this.floor = fixedFloor ?? floorOf(target);
  }

  /** The bitrate the encoder should use now. */
  get current(): number {
    return this.kbps;
  }

  /**
   * A new session or a new target (another performance mode): start from the top, or from
   * `start` when that's lower (a lighter mode starts no higher than what the upload carried;
   * it climbs back from there as usual).
   */
  reset(target: number, start = target): void {
    this.target = target;
    this.floor = this.fixedFloor ?? floorOf(target);
    this.kbps = Math.max(this.floor, Math.min(target, Math.round(start)));
    this.lastChange = -Infinity;
    this.clearSince = null;
    this.prev = null;
    this.prev2 = null;
    this.congested = false;
    this.cuts = 0;
    this.farReadings = 0;
    this.ceiling = Infinity;
    this.ceilingUntil = -Infinity;
    this.failRate = Infinity;
    this.failAt = -Infinity;
    this.raisedAt = -Infinity;
    this.beforeRaise = 0;
    this.lowSince = null;
  }

  /** The bitrate has been held well under the target for a while: the upload is the limit. */
  starved(at: number): boolean {
    return this.lowSince !== null && at - this.lowSince > STARVED_MS;
  }

  /** After a reconnect: the backlog is gone, so give the lowered bitrate time to prove itself. */
  reconnected(at: number): void {
    this.lastReconnect = at;
    this.lastChange = at;
    this.clearSince = null;
    this.farReadings = 0;
    this.prev = null;
    this.prev2 = null;
  }

  next(s: BitrateSample): BitrateAction {
    const action = this.decide(s);
    if (this.kbps <= this.target * STARVED) this.lowSince ??= s.at;
    else this.lowSince = null;
    this.prev2 = this.prev;
    this.prev = { delayMs: s.delayMs, at: s.at };
    return action;
  }

  /** How fast the delay grows (ms per ms) since the last reading; null without a recent one. */
  private growth(s: BitrateSample): number | null {
    const p = this.prev;
    if (!p || s.at <= p.at || s.at - p.at > GAP_MS) return null;
    return (s.delayMs - p.delayMs) / (s.at - p.at);
  }

  private decide(s: BitrateSample): BitrateAction {
    if (s.delayMs > CONGESTED_MS) return this.behind(s);
    this.farReadings = 0;
    if (s.delayMs < CLEAR_MS) {
      this.clearSince ??= s.at;
      this.congested = false;
      this.cuts = 0;
    } else this.clearSince = null;
    return this.climb(s);
  }

  private behind(s: BitrateSample): BitrateAction {
    this.clearSince = null;
    const growth = this.growth(s);
    const wasBehind = (this.prev?.delayMs ?? 0) > CONGESTED_MS;
    this.farReadings = s.delayMs > RECONNECT_MS ? this.farReadings + 1 : 0;
    // Coming down fast enough to clear soon (else viewers stay far behind for a long time).
    const draining =
      this.prev2 !== null &&
      s.at - this.prev2.at <= 2 * GAP_MS &&
      ((this.prev2.delayMs - s.delayMs) / (s.at - this.prev2.at)) * CLEAR_WITHIN_MS >= s.delayMs;

    // A backlog that keeps building after lowering: only reconnecting throws it away. It
    // restarts a step lower too (the restart takes the current rate), or it builds up again.
    if (
      this.cuts > 0 &&
      this.farReadings >= RECONNECT_READINGS &&
      !draining &&
      s.at - this.lastChange >= SETTLE_MS &&
      s.at - this.lastReconnect > RECONNECT_GAP_MS
    ) {
      this.kbps = Math.max(this.floor, Math.round(this.kbps * DOWN));
      this.cuts++;
      return { kind: 'reconnect' };
    }

    if (!this.congested) {
      // One short spike is the network hiccuping, not the rate being too high. (Growth counts
      // only from a reading that was already behind: any jump past 1.2 s "grows fast".)
      const wasLate = (this.prev?.delayMs ?? 0) >= CLEAR_MS;
      const real = wasBehind || s.delayMs > FAR_BEHIND_MS || (wasLate && (growth ?? 0) >= GROWING);
      if (!real) return null;
      this.congested = true;
      this.cuts = 0;
      // Just raised: that raise was too much; stay at the rate that held. Held for a while: the
      // network dipped; come back to this rate once it's live again.
      if (s.at - this.raisedAt < TRIAL_MS) {
        this.failRate = this.kbps;
        this.failAt = s.at;
        this.ceiling = Math.max(this.floor, this.beforeRaise);
      } else this.ceiling = this.kbps;
      this.ceilingUntil = s.at + CEILING_MS;
    } else {
      // Already lowered: lower again only once that has had time to arrive, and only while the
      // delay isn't coming down by itself.
      if (s.at - this.lastChange < SETTLE_MS) return null;
      // Falling already: the last cut is working (a slow fall is the reconnect rule's to judge).
      if (draining || (growth !== null && growth < 0)) return null;
    }
    const factor = (growth ?? 0) >= GROWING_FAST ? DOWN_FAST : DOWN;
    const next = Math.max(this.floor, Math.round(this.kbps * factor));
    if (next >= this.kbps) return null;
    this.kbps = next;
    this.lastChange = s.at;
    this.cuts++;
    return { kind: 'set', kbps: next, reason: 'congested' };
  }

  private climb(s: BitrateSample): BitrateAction {
    if (s.at > this.ceilingUntil) this.ceiling = Infinity;
    const top = Math.min(this.target, this.ceiling);
    if (this.kbps >= top || this.clearSince === null) return null;
    // Above (or near) a rate that choked lately: small steps, far apart.
    const careful = s.at - this.failAt < REPEAT_MS && this.kbps >= this.failRate * 0.85;
    const wait = careful ? PROBE_MS : STEADY_MS;
    if (s.at - this.clearSince <= wait || s.at - this.lastChange <= wait) return null;
    const raised = careful
      ? this.kbps + Math.max(1, Math.round(this.target * PROBE))
      : Math.round(this.kbps * UP);
    this.beforeRaise = this.kbps;
    this.raisedAt = s.at;
    this.kbps = Math.min(top, raised);
    this.lastChange = s.at;
    this.clearSince = s.at;
    return { kind: 'set', kbps: this.kbps, reason: 'recovered' };
  }
}
