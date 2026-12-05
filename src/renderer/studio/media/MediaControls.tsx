import { useEffect, useState } from 'react';
import { Film, Music, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { IconButton } from '../components/Button';
import { cn } from '../lib/cn';
import { useMediaStore } from '../state/media';
import { usePlayerStore } from '../state/player';
import { durationKey, usePlaybackStore, type PlaybackGroup } from '../state/playback';
import { useStudioStore } from '../state/studio';
import type { MediaSceneItem } from '../scenes/sceneItems';
import { clock, positionAt, type Playback } from './playback';
import { groupVideos } from './stageVideos';

/**
 * One bar under the pictures, like a switcher's media bar: it controls the video last selected
 * (play/pause, back to the start, seek, time). On Live, that's what the stream plays; only in
 * Preview, it's Preview's copy. With no video chosen, it controls the background track.
 */
export function MediaControls() {
  const focused = usePlaybackStore((s) => s.focused);
  const track = usePlayerStore((s) => s.mediaId);
  const video = useStudioStore(
    useShallow((s) => {
      if (!focused) return null;
      for (const group of ['out', 'edit'] as const) {
        const item = groupVideos(s, group).find((i) => i.id === focused);
        if (item) return { group, item };
      }
      return null;
    }),
  );
  if (!video && !track) return null;
  return (
    <div className="w-full shrink-0 pt-2">
      {video ? (
        <VideoRow group={video.group} item={video.item} />
      ) : (
        track && <TrackRow mediaId={track} />
      )}
    </div>
  );
}

function VideoRow({ group, item }: { group: PlaybackGroup; item: MediaSceneItem }) {
  const playback = usePlaybackStore((s) => s[group][item.id]);
  const duration = usePlaybackStore((s) => s.durations[durationKey(group, item.id)] ?? null);
  const toggle = usePlaybackStore((s) => s.toggle);
  const seek = usePlaybackStore((s) => s.seek);
  const restart = usePlaybackStore((s) => s.restart);
  if (!playback) return null;
  return (
    <Row
      tally={group === 'out' ? 'live' : 'preview'}
      icon={<Film size={13} />}
      name={item.label || item.name}
      playback={playback}
      duration={duration}
      loop={item.loop}
      onToggle={() => toggle(group, item.id, item.loop)}
      onSeek={(t) => seek(group, item.id, t)}
      extra={
        <IconButton
          icon={RotateCcw}
          label="Back to the start"
          size="sm"
          onClick={() => restart(group, item.id)}
        />
      }
    />
  );
}

/** The background track (Media › audio): on the monitoring device and in the stream. */
function TrackRow({ mediaId }: { mediaId: string }) {
  const playing = usePlayerStore((s) => s.playing);
  const position = usePlayerStore((s) => s.position);
  const at = usePlayerStore((s) => s.at);
  const loop = usePlayerStore((s) => s.loop);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const toggle = usePlayerStore((s) => s.toggle);
  const seek = usePlayerStore((s) => s.seek);
  const stop = usePlayerStore((s) => s.stop);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const name = useMediaStore((s) => s.items.find((i) => i.id === mediaId)?.name);
  return (
    <Row
      icon={<Music size={13} />}
      name={name ?? 'Background audio'}
      playback={{ playing, position, at }}
      duration={duration}
      loop={loop}
      onToggle={toggle}
      onSeek={seek}
      extra={
        <>
          <IconButton icon={Square} label="Stop the background track" size="sm" onClick={stop} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            aria-label="Background volume"
            data-tip={`Volume ${Math.round(volume * 100)} %`}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="no-drag h-1 w-14 shrink-0 cursor-pointer appearance-none rounded-full bg-white/10 accent-(--accent)"
          />
        </>
      }
    />
  );
}

interface RowProps {
  /** Where the video plays: Live (the stream) or only Preview. */
  tally?: 'live' | 'preview';
  icon: React.ReactNode;
  name: string;
  playback: Playback;
  duration: number | null;
  loop: boolean;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
  extra: React.ReactNode;
}

function Row({ tally, icon, name, playback, duration, loop, onToggle, onSeek, extra }: RowProps) {
  // Never before the playback's own moment (the clock renews only every 250 ms).
  const now = Math.max(useNow(playback.playing), playback.at);
  const t = positionAt(playback, now, duration, loop);
  // While the bar is dragged it shows where it will land; the seek happens on letting go, so
  // the stream isn't sent a jump for every pixel.
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? t;
  const max = duration ?? 0;
  const commit = () => {
    if (draft !== null) onSeek(draft);
    setDraft(null);
  };
  const pct = max ? (shown / max) * 100 : 0;
  return (
    <div className="flex h-8 min-w-0 items-center gap-1.5 rounded-md bg-white/[0.03] pr-2 pl-2">
      {tally && (
        <span
          className={cn(
            'shrink-0 text-[10px] font-semibold',
            tally === 'live' ? 'text-live' : 'text-preview',
          )}
        >
          {tally === 'live' ? 'LIVE' : 'PREVIEW'}
        </span>
      )}
      <span className={cn('shrink-0', playback.playing ? 'text-ink-2' : 'text-ink-3')}>{icon}</span>
      <span
        className="max-w-[30%] min-w-0 shrink truncate text-[11.5px] text-ink-2"
        data-tip={name}
      >
        {name}
      </span>
      <IconButton
        icon={playback.playing ? Pause : Play}
        label={playback.playing ? 'Pause' : 'Play'}
        size="sm"
        onClick={onToggle}
      />
      <input
        type="range"
        min={0}
        max={max || 1}
        step={0.1}
        value={max ? shown : 0}
        disabled={!max}
        aria-label={`Position in ${name}`}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        style={{
          background: `linear-gradient(to right, var(--accent) ${pct}%, rgb(255 255 255 / 0.1) ${pct}%)`,
        }}
        className="no-drag h-1 min-w-10 flex-1 cursor-pointer appearance-none rounded-full disabled:cursor-default [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
      />
      <span className="shrink-0 font-mono text-[10.5px] text-ink-3 tabular-nums">
        {clock(shown)}
        {duration ? ` / ${clock(duration)}` : ''}
      </span>
      {extra}
    </div>
  );
}

/** The time now, renewed four times a second while something plays. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);
  return now;
}
