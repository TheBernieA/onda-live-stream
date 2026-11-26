import { redactKeys } from './ffmpegArgs';

/** The logging the engine and its Electron helpers expect (Lampstand's shape). */
export interface Logger {
  debug(msg: string, data?: Record<string, unknown>): void;
  info(msg: string, data?: Record<string, unknown>): void;
  warn(msg: string, data?: Record<string, unknown>): void;
  error(msg: string, data?: Record<string, unknown>): void;
  child(module: string): Logger;
}

/**
 * A console logger. Every message and value goes through `redactKeys`, so a stream key that
 * slips into an ffmpeg line or an address is never printed. `sink` also gets each line (already
 * redacted), e.g. for a log file.
 */
export function consoleLogger(module = 'onda', sink?: (line: string) => void): Logger {
  const clean = (data?: Record<string, unknown>): string =>
    data ? ` ${redactKeys(JSON.stringify(data))}` : '';
  const line = (level: string, msg: string, data?: Record<string, unknown>): string => {
    const l = `[${level}] ${module}: ${redactKeys(msg)}${clean(data)}`;
    sink?.(l);
    return l;
  };
  return {
    debug: (m, d) => console.debug(line('debug', m, d)),
    info: (m, d) => console.info(line('info', m, d)),
    warn: (m, d) => console.warn(line('warn', m, d)),
    error: (m, d) => console.error(line('error', m, d)),
    child: (sub) => consoleLogger(`${module}/${sub}`, sink),
  };
}
