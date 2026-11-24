import { useEffect, type RefObject } from 'react';
import { usePrefsStore } from '../state/prefs';

/**
 * Plays a media element on the monitoring device (Settings › Audio), following it when it
 * changes, back to the system default included. `remount` changes when the element is replaced
 * (a new track), so the new one is routed too.
 */
export function useMonitorSink(
  el: RefObject<HTMLMediaElement | null>,
  enabled = true,
  remount?: unknown,
): void {
  const monitor = usePrefsStore((s) => s.monitorDeviceId);
  useEffect(() => {
    const a = el.current;
    if (!a || !enabled) return;
    void a.setSinkId(monitor === 'default' ? '' : monitor).catch(() => undefined);
  }, [el, enabled, monitor, remount]);
}
