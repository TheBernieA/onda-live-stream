import { useEffect, useState } from 'react';

const POLL_MS = 2000;
/** Two minutes of samples. */
export const HISTORY = 60;

export interface MetricsHistory {
  cpu: number[];
  memoryMB: number[];
  /** The encoder's part of the latest sample (null when it isn't running). */
  encoder: { cpu: number; memoryMB: number } | null;
}

const EMPTY: MetricsHistory = { cpu: [], memoryMB: [], encoder: null };
const keep = (list: number[], v: number): number[] => [...list.slice(1 - HISTORY), v];

/** Onda's CPU and memory over the last two minutes, asked every 2 s while the window is visible. */
export function useAppMetrics(): MetricsHistory {
  const [history, setHistory] = useState<MetricsHistory>(EMPTY);
  useEffect(() => {
    const tick = (): void => {
      if (document.visibilityState !== 'visible') return;
      void window.onda.appMetrics().then((m) => {
        if (m)
          setHistory((h) => ({
            cpu: keep(h.cpu, m.cpu),
            memoryMB: keep(h.memoryMB, m.memoryMB),
            encoder: m.encoder,
          }));
      });
    };
    tick();
    const timer = window.setInterval(tick, POLL_MS);
    return () => clearInterval(timer);
  }, []);
  return history;
}
