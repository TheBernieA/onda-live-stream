import { useEffect, useState, type ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  Film,
  ListMusic,
  Music,
  Pause,
  Play,
  Repeat,
  SkipBack,
  Square,
  Volume1,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react';
import { MenuItem, MenuLabel, Popover } from '../components/Popover';
import { useShallow } from 'zustand/react/shallow';
import { MediaThumb } from '../components/MediaThumb';
import { cn } from '../lib/cn';
import { useMediaStore } from '../state/media';
import { usePlayerStore } from '../state/player';
import { durationKey, usePlaybackStore, type PlaybackGroup } from '../state/playback';
import { useStudioStore } from '../state/studio';
import type { MediaSceneItem } from '../scenes/sceneItems';
import { clock, positionAt, type Playback } from './playback';
import { groupVideos } from './stageVideos';

/**
 * The media bar under the pictures, like a switcher's: one transport for the media in play.
 * It controls the video or sound last selected (on Live that's what the stream plays; only in
 * Preview, Preview's copy), or the background music (Media › audio › Play as background music).
 * With more than one playing, the picker at its right moves it to any of them; with nothing
 * selected it takes Live's first.
 */
export function MediaControls() {
  const focused = usePlaybackStore((s) => s.focused);
  const target = usePlaybackStore((s) => s.barTarget);
  const setTarget = usePlaybackStore((s) => s.setBarTarget);
  const focus = usePlaybackStore((s) => s.focus);
  const track = usePlayerStore((s) => s.mediaId);
  const trackName = useMediaStore((s) => s.items.find((m) => m.id === track)?.name);
  const out = useStudioStore(useShallow((s) => groupVideos(s, 'out')));
  const edit = useStudioStore(useShallow((s) => groupVideos(s, 'edit')));

  const outIds = new Set(out.map((i) => i.id));
  const items = [...out, ...edit.filter((i) => !outIds.has(i.id))];
  const groupOfItem = (id: string): PlaybackGroup => (outIds.has(id) ? 'out' : 'edit');
  // The selected one, else (no music either) Live's first.
  const item = items.find((i) => i.id === focused) ?? (!track ? (out[0] ?? edit[0]) : undefined);
  if (!item && !track) return null;
  const showItem = item && (target === 'video' || !track);

  const options: SwitchOption[] = [
    ...items.map((i) => ({
      id: i.id,
      name: i.label || i.name,
      icon: i.kind === 'audio' ? Music : Film,
      where: groupOfItem(i.id) === 'out' ? ('Live' as const) : ('Preview' as const),
    })),
    ...(track
      ? [
          {
            id: TRACK,
            name: trackName ?? 'Background music',
            icon: ListMusic,
            where: 'Background' as const,
          },
        ]
      : []),
  ];
  const current = showItem ? item.id : TRACK;
  const picker =
    options.length > 1 ? (
      <MediaSwitch
        options={options}
        value={current}
        onChange={(id) => {
          if (id === TRACK) setTarget('track');
          else {
            focus(id);
            setTarget('video');
          }
        }}
      />
    ) : null;
  return (
    <div className="flex w-full shrink-0 justify-center pt-2.5">
      {showItem ? (
        <VideoBar group={groupOfItem(item.id)} item={item} picker={picker} />
      ) : (
        track && <TrackBar mediaId={track} picker={picker} />
      )}
    </div>
  );
}

/** The background music's place among the picker's options. */
const TRACK = '\u0000track';

interface SwitchOption {
  id: string;
  name: string;
  icon: LucideIcon;
  where: 'Live' | 'Preview' | 'Background';
}

/** Up to this many options show as buttons; more open as a list. */
const BUTTONS_MAX = 4;

/** What the bar controls, among everything playing. */
function MediaSwitch({
  options,
  value,
  onChange,
}: {
  options: SwitchOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (options.length > BUTTONS_MAX) {
    const now = options.find((o) => o.id === value);
    return (
      <Popover
        align="end"
        className="w-72"
        trigger={({ toggle, open }) => (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-label="Control another media"
            data-tip="Control another media"
            className="no-drag flex h-7 shrink-0 items-center gap-1 rounded-md border border-line bg-black/20 px-2 text-[11.5px] text-ink-2 hover:text-ink"
          >
            {now && <now.icon size={13} />}
            {options.length}
            <ChevronDown size={12} />
          </button>
        )}
      >
        {(close) => (
          <>
            <MenuLabel>Control</MenuLabel>
            {options.map((o) => (
              <MenuItem
                key={o.id}
                icon={o.icon}
                label={o.name}
                hint={o.where}
                trailing={o.id === value ? <Check size={14} className="text-accent" /> : undefined}
                onSelect={() => {
                  onChange(o.id);
                  close();
                }}
              />
            ))}
          </>
        )}
      </Popover>
    );
  }
  return (
    <div className="flex shrink-0 rounded-md border border-line bg-black/20 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-label={`Control ${o.name} (${o.where})`}
          aria-pressed={o.id === value}
          data-tip={`${o.name} · ${o.where}`}
          onClick={() => onChange(o.id)}
          className={cn(
            'no-drag relative grid h-6 w-7 place-items-center rounded transition',
            o.id === value ? 'bg-white/[0.1] text-ink' : 'text-ink-3 hover:text-ink-2',
          )}
        >
          <o.icon size={13} />
          {o.where !== 'Background' && (
            <span
              className={cn(
                'absolute right-0.5 bottom-0.5 size-1 rounded-full',
                o.where === 'Live' ? 'bg-live' : 'bg-preview',
              )}
            />
          )}
        </button>
      ))}
    </div>
  );
}

function VideoBar({
  group,
  item,
  picker,
}: {
  group: PlaybackGroup;
  item: MediaSceneItem;
  picker: ReactNode;
}) {
  const playback = usePlaybackStore((s) => s[group][item.id]);
  const duration = usePlaybackStore((s) => s.durations[durationKey(group, item.id)] ?? null);
  const toggle = usePlaybackStore((s) => s.toggle);
  const seek = usePlaybackStore((s) => s.seek);
  const restart = usePlaybackStore((s) => s.restart);
  const media = useMediaStore((s) => s.items.find((m) => m.id === item.mediaId));
  // The scene the item is in on this picture (Live's, or Preview's).
  const sceneId = useStudioStore((s) =>
    group === 'out' ? (s.live?.sceneId ?? s.activeSceneId) : s.previewSceneId,
  );
  const updateItem = useStudioStore((s) => s.updateItem);
  if (!playback) return null;
  return (
    <Bar
      thumb={
        item.kind === 'audio' ? (
          <Music size={15} className="text-ink-2" />
        ) : media ? (
          <MediaThumb m={media} />
        ) : (
          <Film size={15} className="text-ink-2" />
        )
      }
      name={item.label || item.name}
      tag={group === 'out' ? 'live' : 'preview'}
      picker={picker}
      playback={playback}
      duration={duration}
      loop={item.loop}
      onToggle={() => toggle(group, item.id, item.loop)}
      onSeek={(t) => seek(group, item.id, t)}
      onRestart={() => restart(group, item.id)}
      end={
        <ToolButton
          icon={Repeat}
          label={item.loop ? 'Repeat: on' : 'Repeat: off'}
          active={item.loop}
          onClick={() => updateItem(sceneId, item.id, { loop: !item.loop })}
        />
      }
    />
  );
}

/** The background track (Media › audio): on the monitoring device and in the stream. */
function TrackBar({ mediaId, picker }: { mediaId: string; picker: ReactNode }) {
  const playing = usePlayerStore((s) => s.playing);
  const position = usePlayerStore((s) => s.position);
  const at = usePlayerStore((s) => s.at);
  const loop = usePlayerStore((s) => s.loop);
  const duration = usePlayerStore((s) => s.duration);
  const toggle = usePlayerStore((s) => s.toggle);
  const seek = usePlayerStore((s) => s.seek);
  const stop = usePlayerStore((s) => s.stop);
  const setLoop = usePlayerStore((s) => s.setLoop);
  const name = useMediaStore((s) => s.items.find((i) => i.id === mediaId)?.name);
  return (
    <Bar
      thumb={<Music size={15} className="text-ink-2" />}
      name={name ?? 'Background audio'}
      tag="background"
      picker={picker}
      playback={{ playing, position, at }}
      duration={duration}
      loop={loop}
      onToggle={toggle}
      onSeek={seek}
      onRestart={() => seek(0)}
      onStop={stop}
      end={
        <>
          <ToolButton
            icon={Repeat}
            label={loop ? 'Repeat: on' : 'Repeat: off'}
            active={loop}
            onClick={() => setLoop(!loop)}
          />
          <TrackVolume />
        </>
      }
    />
  );
}

const TAGS = {
  live: { label: 'Live', dot: 'bg-live', text: 'text-live' },
  preview: { label: 'Preview · only you hear it', dot: 'bg-preview', text: 'text-preview' },
  background: { label: 'Background', dot: 'bg-accent', text: 'text-ink-3' },
} as const;

interface BarProps {
  thumb: ReactNode;
  name: string;
  /** Where it plays: Live (the stream), only Preview, or the background track. */
  tag: keyof typeof TAGS;
  picker: ReactNode;
  playback: Playback;
  duration: number | null;
  loop: boolean;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
  onRestart: () => void;
  onStop?: () => void;
  end?: ReactNode;
}

function Bar(p: BarProps) {
  const tag = TAGS[p.tag];
  return (
    <div className="flex h-12 w-full max-w-[820px] min-w-0 items-center gap-3 rounded-lg border border-line bg-raised px-2 shadow-(--edge)">
      <div className="flex w-[200px] min-w-24 shrink items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-white/[0.05]">
          {p.thumb}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[12px] font-medium text-ink" data-tip={p.name}>
            {p.name}
          </span>
          <span className={cn('flex items-center gap-1.5 text-[10.5px]', tag.text)}>
            <span className={cn('size-1.5 shrink-0 rounded-full', tag.dot)} />
            <span className="truncate">{tag.label}</span>
          </span>
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <ToolButton icon={SkipBack} label="Back to the start" onClick={p.onRestart} />
        <button
          type="button"
          onClick={p.onToggle}
          aria-label={p.playback.playing ? 'Pause' : 'Play'}
          data-tip={p.playback.playing ? 'Pause' : 'Play'}
          className="no-drag grid size-8 place-items-center rounded-full bg-ink text-bg transition hover:bg-white active:scale-95"
        >
          {p.playback.playing ? (
            <Pause size={14} fill="currentColor" strokeWidth={0} />
          ) : (
            <Play size={14} fill="currentColor" strokeWidth={0} className="translate-x-px" />
          )}
        </button>
        {p.onStop && <ToolButton icon={Square} label="Stop" onClick={p.onStop} />}
      </div>
      <Scrubber
        name={p.name}
        playback={p.playback}
        duration={p.duration}
        loop={p.loop}
        onSeek={p.onSeek}
      />
      {p.end && <div className="flex shrink-0 items-center gap-1">{p.end}</div>}
      {p.picker}
    </div>
  );
}

/** Elapsed, the bar (seeks on letting go, so the stream gets one jump, not one per pixel), left. */
function Scrubber({
  name,
  playback,
  duration,
  loop,
  onSeek,
}: {
  name: string;
  playback: Playback;
  duration: number | null;
  loop: boolean;
  onSeek: (seconds: number) => void;
}) {
  // Never before the playback's own moment (the clock renews only every 250 ms).
  const now = Math.max(useNow(playback.playing), playback.at);
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? positionAt(playback, now, duration, loop);
  const max = duration ?? 0;
  const pct = max ? Math.min(100, (shown / max) * 100) : 0;
  const commit = () => {
    if (draft !== null) onSeek(draft);
    setDraft(null);
  };
  return (
    <div className="flex min-w-60 flex-1 items-center gap-2.5">
      <span className="w-10 shrink-0 text-right font-mono text-[10.5px] text-ink-2 tabular-nums">
        {clock(shown)}
      </span>
      <div className="group relative flex h-5 flex-1 items-center">
        <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/[0.08] transition-[height] group-hover:h-1.5">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-accent"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute size-3 -translate-x-1/2 rounded-full bg-white shadow-[0_0_0_3px_rgb(0_0_0/0.35)] transition-opacity',
            draft === null ? 'opacity-0 group-hover:opacity-100' : 'opacity-100',
          )}
          style={{ left: `${pct}%` }}
        />
        <input
          type="range"
          min={0}
          max={max || 1}
          step={0.1}
          value={max ? Math.min(shown, max) : 0}
          disabled={!max}
          aria-label={`Position in ${name}`}
          onChange={(e) => setDraft(Number(e.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
          className="no-drag absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </div>
      <span className="w-11 shrink-0 font-mono text-[10.5px] text-ink-3 tabular-nums">
        {duration ? `-${clock(Math.max(0, duration - shown))}` : '--:--'}
      </span>
    </div>
  );
}

/** Volume of the background track, with a mute that remembers the level. */
function TrackVolume() {
  const volume = usePlayerStore((s) => s.volume);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const [before, setBefore] = useState(1);
  const Icon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const pct = volume * 100;
  return (
    <div className="flex items-center gap-1">
      <ToolButton
        icon={Icon}
        label={volume === 0 ? 'Unmute' : 'Mute'}
        onClick={() => {
          if (volume === 0) setVolume(before || 1);
          else {
            setBefore(volume);
            setVolume(0);
          }
        }}
      />
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        aria-label="Background volume"
        data-tip={`Volume ${Math.round(pct)} %`}
        onChange={(e) => setVolume(Number(e.target.value))}
        style={{
          background: `linear-gradient(to right, var(--color-ink-2) ${pct}%, rgb(255 255 255 / 0.08) ${pct}%)`,
        }}
        className="no-drag h-1 w-16 cursor-pointer appearance-none rounded-full [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
      />
    </div>
  );
}

function ToolButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: typeof Play;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      data-tip={label}
      onClick={onClick}
      className={cn(
        'no-drag grid size-7 place-items-center rounded-md transition hover:bg-white/[0.06]',
        active ? 'text-accent' : 'text-ink-2 hover:text-ink',
      )}
    >
      <Icon size={15} />
    </button>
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
