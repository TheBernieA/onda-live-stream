import { useEffect, useState } from 'react';
import { useSessionStore } from '../state/session';
import { addSample, EMPTY_HISTORY, type StreamHistory } from './streamHistory';

const SAMPLE_MS = 2000;

/**
 * The stream's readings over the last two minutes, one sample every 2 s while live. A new
 * session starts a new history; the last one stays to look at after the stream ends.
 */
export function useStreamHistory(): StreamHistory {
  const [history, setHistory] = useState<StreamHistory>(EMPTY_HISTORY);
  useEffect(() => {
    let wasIdle = true;
    const timer = window.setInterval(() => {
      const s = useSessionStore.getState().status;
      const running = s !== null && s.state !== 'idle';
      if (running && wasIdle) setHistory(EMPTY_HISTORY);
      wasIdle = !running;
      if (s?.state === 'live') setHistory((h) => addSample(h, s));
    }, SAMPLE_MS);
    return () => clearInterval(timer);
  }, []);
  return history;
}
