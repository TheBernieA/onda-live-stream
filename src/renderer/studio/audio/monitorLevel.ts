import { dbToGain } from './levels';
import type { Channel, Master } from './mixerModel';

/**
 * How loud media is in the studio (your monitoring device): the Media channel's fader and Master's,
 * silent when either is muted, at most full volume (a media element can't play louder). The stream
 * window applies the same in its audio graph instead. Pure.
 */
export function mediaMonitorGain(channels: readonly Channel[], master: Master): number {
  if (master.muted) return 0;
  const media = channels.find((c) => c.kind === 'media');
  if (media?.muted) return 0;
  const gain = dbToGain(master.volumeDb) * (media ? dbToGain(media.volumeDb) : 1);
  return Math.min(1, Math.max(0, gain));
}
