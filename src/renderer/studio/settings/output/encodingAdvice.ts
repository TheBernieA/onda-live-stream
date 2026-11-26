import { ENCODER_CAPS, type Encoding, type StreamEncoderId } from '../../../../engine/types';

export interface Advice {
  tone: 'warn' | 'info';
  text: string;
}

/**
 * Plain-language warnings for advanced settings that work but cost something: delay, or a
 * stream some platforms won't take. Only settings the chosen encoder actually uses count.
 */
export function encodingAdvice(e: Encoding, encoder: StreamEncoderId): Advice[] {
  const caps = ENCODER_CAPS[encoder];
  const out: Advice[] = [];
  if (e.rateControl === 'cqp' && caps.rateControls.includes('cqp')) {
    out.push({
      tone: 'warn',
      text: 'Constant quality ignores the bitrate. Platforms expect a steady bitrate: use it for recording, not streaming.',
    });
  }
  if (e.keyframeSec !== 2) {
    out.push({
      tone: e.keyframeSec > 4 ? 'warn' : 'info',
      text: `YouTube and Twitch ask for a keyframe every 2 s; every ${e.keyframeSec} s ${e.keyframeSec > 4 ? 'may be rejected' : 'works on most platforms'}.`,
    });
  }
  const delay = [
    caps.bFrames && e.profile !== 'baseline' && e.bFrames > 0
      ? `${e.bFrames} B-frame${e.bFrames > 1 ? 's' : ''}`
      : null,
    caps.lookahead && e.lookahead ? 'look-ahead' : null,
  ].filter((x): x is string => x !== null);
  if (delay.length) {
    out.push({
      tone: 'info',
      text: `Adds delay: ${delay.join(' and ')}. Sharper motion at the same bitrate.`,
    });
  }
  if (e.profile === 'baseline') {
    out.push({
      tone: 'info',
      text: 'Baseline is for very old players; High looks better at the same bitrate.',
    });
  }
  return out;
}
