import { closeSync, mkdirSync, openSync, renameSync, statSync, writeSync } from 'node:fs';
import { join } from 'node:path';

/** A log file this big starts afresh (the previous one is kept as onda.1.log). */
export const LOG_MAX_BYTES = 5 * 1024 * 1024;
/** Lines kept while the file isn't open yet (before the app is ready). */
const EARLY_LINES = 500;

/**
 * Onda's log on disk (`logs/onda.log` in its data folder; macOS: ~/Library/Application Support/Onda), so a stream can be looked into after
 * it ends. Lines arrive already redacted (consoleLogger): no stream key is ever written. Two
 * files at most: the current one and the one before. Writes are synchronous: a few short lines
 * every few seconds, and nothing is lost if the app crashes.
 */
export class LogFile {
  private fd: number | null = null;
  private file = '';
  private bytes = 0;
  private early: string[] = [];

  constructor(
    private readonly maxBytes = LOG_MAX_BYTES,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Start writing into `dir` (made if missing); lines logged before this go first. */
  open(dir: string): string {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'onda.log');
    this.bytes = sizeOf(this.file);
    if (this.bytes > this.maxBytes) this.rotate();
    else this.fd = openSync(this.file, 'a');
    const early = this.early;
    this.early = [];
    for (const l of early) this.writeStamped(l);
    return this.file;
  }

  write(line: string): void {
    const stamped = `${this.now().toISOString()} ${line}\n`;
    // Before the file is open: kept with the time it was logged, not the time it's written.
    if (this.fd === null) {
      if (!this.file && this.early.length < EARLY_LINES) this.early.push(stamped);
      return;
    }
    this.writeStamped(stamped);
  }

  private writeStamped(stamped: string): void {
    if (this.fd === null) return;
    try {
      this.bytes += writeSync(this.fd, stamped);
      if (this.bytes > this.maxBytes) this.rotate();
    } catch {
      // A full disk or a removed folder mustn't take the app down: the console still has it.
    }
  }

  close(): Promise<void> {
    if (this.fd !== null) closeSync(this.fd);
    this.fd = null;
    return Promise.resolve();
  }

  private rotate(): void {
    if (this.fd !== null) closeSync(this.fd);
    this.fd = null;
    try {
      renameSync(this.file, join(this.file, '..', 'onda.1.log'));
    } catch {
      // nothing to keep
    }
    this.fd = openSync(this.file, 'a');
    this.bytes = 0;
  }
}

const sizeOf = (file: string): number => {
  try {
    return statSync(file).size;
  } catch {
    return 0;
  }
};
