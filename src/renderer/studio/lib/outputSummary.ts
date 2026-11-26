import { performanceProfile, streamSize } from '../../../engine/performance';
import { ENCODER_SHORT_NAMES, STREAM_ENCODERS, type StreamSettings } from '../../../engine/types';

export interface OutputSummary {
  /** "1280×720", or "Auto" when the computer decides when going live. */
  size: string;
  /** "30 fps", or '' with Auto. */
  fps: string;
  encoder: string;
  /** "160 kb/s", or '' with Auto. */
  audio: string;
}

type Prefs = Pick<StreamSettings, 'performance' | 'outputMode' | 'quality'>;

const isEncoder = (v: string): v is (typeof STREAM_ENCODERS)[number] =>
  (STREAM_ENCODERS as readonly string[]).includes(v);

/** What the stream will be, in a few words, from the output settings. */
export function outputSummary(p: Prefs): OutputSummary {
  const auto = 'GPU · auto';
  if (p.outputMode === 'advanced' || p.performance === 'custom') {
    const encoder = isEncoder(p.quality.encoder) ? ENCODER_SHORT_NAMES[p.quality.encoder] : auto;
    const q = p.quality;
    return {
      size: `${streamSize(q.height).width}×${q.height}`,
      fps: `${q.fps} fps`,
      encoder,
      audio: `${q.audioKbps} kb/s`,
    };
  }
  if (p.performance === 'auto') return { size: 'Auto', fps: '', encoder: auto, audio: '' };
  const prof = performanceProfile(p.performance);
  return {
    size: `${streamSize(prof.height).width}×${prof.height}`,
    fps: `${prof.fps} fps`,
    encoder: auto,
    audio: `${prof.audioKbps} kb/s`,
  };
}
