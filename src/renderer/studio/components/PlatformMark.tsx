import { PLATFORMS, type PlatformId } from '../platforms/platforms';
import { cn } from '../lib/cn';

/** Simple white glyphs on the platform's colour (shapes drawn for Onda, 24×24). */
const GLYPHS: Record<PlatformId, string> = {
  youtube: 'M9.5 7.5v9l7.5-4.5z',
  twitch: 'M6 4h13v8.5L15.5 16H12l-2.5 2.5V16H6zm5 3.5v4.5m4-4.5v4.5',
  facebook:
    'M13.5 20v-7h2.4l.4-2.8h-2.8V8.5c0-.8.3-1.4 1.4-1.4h1.5V4.6a19 19 0 0 0-2.2-.1c-2.2 0-3.6 1.3-3.6 3.7v2H8.2V13h2.4v7z',
  kick: 'M6 4h4v5h2V7h2V5h4v5h-2v2h-2v0h2v2h2v5h-4v-2h-2v-2h-2v4H6z',
  custom: 'M5 12h14M12 5v14',
  srt: 'M4 12h4l2-5 4 10 2-5h4',
};
const FILLED: Record<PlatformId, boolean> = {
  youtube: true,
  twitch: false,
  facebook: true,
  kick: true,
  custom: false,
  srt: false,
};

export function PlatformMark({
  platform,
  size = 20,
  className,
}: {
  platform: PlatformId;
  size?: number;
  className?: string;
}) {
  const { color, name } = PLATFORMS[platform];
  const dark = platform === 'kick';
  return (
    <span
      role="img"
      aria-label={name}
      className={cn('inline-grid shrink-0 place-items-center rounded-[28%]', className)}
      style={{ width: size, height: size, background: color }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} aria-hidden>
        <path
          d={GLYPHS[platform]}
          fill={FILLED[platform] ? (dark ? '#0b0b0f' : '#fff') : 'none'}
          stroke={FILLED[platform] ? 'none' : dark ? '#0b0b0f' : '#fff'}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
