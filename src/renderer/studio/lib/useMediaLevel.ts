import { useMixerStore } from '../state/mixer';
import { mediaMonitorGain } from '../audio/monitorLevel';
import { inStreamWindow } from './streamWindow';

/**
 * The volume media plays at here: in the studio, the mixer's Media and Master faders; in the
 * stream window 1 (its audio graph applies them, to what the stream sends).
 */
export function useMediaLevel(): number {
  return useMixerStore((s) => (inStreamWindow ? 1 : mediaMonitorGain(s.channels, s.master)));
}
