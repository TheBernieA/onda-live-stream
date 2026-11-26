import type { Logger } from '../../engine/logger';
import type { Fetch } from '../accounts/google';
import type { AccountPlatform, ChatEvent, ChatStatus } from '../ipcContract';

/** One platform's live chat: follows it while started, sends messages to it. */
export interface ChatProvider {
  start(): void;
  stop(): void;
  /** True when the platform took the message. */
  send(text: string): Promise<boolean>;
}

export interface ProviderDeps {
  fetch: Fetch;
  /** An access token for the platform, or null when its account was disconnected. */
  token: () => Promise<string | null>;
  /** The API refused the token (401): get a fresh one next time. */
  dropToken: () => void;
  emit: (e: ChatEvent) => void;
  /** Run `fn` after `ms`; returns a cancel. Injected so tests control time. */
  schedule: (fn: () => void, ms: number) => () => void;
  log: Logger;
}

export const realSchedule = (fn: () => void, ms: number): (() => void) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

/**
 * The bookkeeping every polling provider needs: a run number so a stopped (or restarted) run's
 * late answers are ignored, one pending timer, and a status reported only when it changes.
 */
export abstract class PollingProvider implements ChatProvider {
  private run = 0;
  private cancel: (() => void) | null = null;
  private status: ChatStatus | null = null;

  constructor(protected readonly d: ProviderDeps) {}

  protected abstract readonly platform: AccountPlatform;
  /** The first step of a run (find the chat). */
  protected abstract begin(run: number): Promise<void>;
  abstract send(text: string): Promise<boolean>;
  /** Forget per-run state (chat id, page token). */
  protected abstract reset(): void;

  start(): void {
    this.stop();
    const run = ++this.run;
    this.setStatus('connecting');
    this.later(run, 0, () => this.begin(run));
  }

  stop(): void {
    this.run++;
    this.cancel?.();
    this.cancel = null;
    this.reset();
    this.setStatus(null);
  }

  /** Still the current run (not stopped or restarted while awaiting). */
  protected current(run: number): boolean {
    return run === this.run;
  }

  protected later(run: number, ms: number, step: () => Promise<void>): void {
    if (!this.current(run)) return;
    this.cancel?.();
    this.cancel = this.d.schedule(() => {
      if (!this.current(run)) return;
      step().catch((err: unknown) => {
        // Network trouble: say so and try again shortly.
        this.d.log.warn('chat step failed', {
          platform: this.platform,
          reason: err instanceof Error ? err.message : 'unknown',
        });
        if (!this.current(run)) return;
        this.setStatus('error');
        this.later(run, RETRY_MS, () => this.begin(run));
      });
    }, ms);
  }

  protected setStatus(status: ChatStatus | null): void {
    if (status === this.status) return;
    this.status = status;
    this.d.emit({ type: 'status', platform: this.platform, status });
  }
}

/** After an error, try again in this long. */
export const RETRY_MS = 30_000;
