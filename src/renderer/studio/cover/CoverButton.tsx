import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ChevronDown, EyeOff, Music, Plus } from 'lucide-react';
import { BackgroundGrid } from '../backgrounds/BackgroundGrid';
import { Dropdown } from '../components/Dropdown';
import { TextInput } from '../components/Field';
import { Popover } from '../components/Popover';
import { Segmented } from '../components/Segmented';
import { Slider } from '../components/Slider';
import { Switch } from '../components/Switch';
import { cn } from '../lib/cn';
import { useCoverStore } from '../state/cover';
import { useMediaStore } from '../state/media';
import { COVER_COUNTDOWNS } from './cover';
import { CoverPicture } from './CoverLayer';

/** The cover's keyboard shortcut (⌘⇧B on a Mac, Ctrl+Shift+B elsewhere): "be right back". */
export const COVER_SHORTCUT = window.onda.platform === 'darwin' ? '⌘ ⇧ B' : 'Ctrl ⇧ B';

/**
 * Cover / Uncover in the top bar: one press hides Live behind the cover at once; the arrow opens
 * what the cover shows and plays.
 */
export function CoverButton() {
  const on = useCoverStore((s) => s.on);
  const toggle = useCoverStore((s) => s.toggle);
  useCoverShortcut(toggle);

  return (
    <div className="no-drag flex items-center">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        data-tip={`${on ? 'Show Live again' : 'Hide Live behind the cover'} (${COVER_SHORTCUT})`}
        className={cn(
          'flex h-8 items-center gap-1.5 rounded-l-[10px] border border-r-0 px-3 text-[13px] font-medium transition',
          on
            ? 'border-warn/60 bg-warn/20 text-warn hover:bg-warn/30'
            : 'border-line bg-white/[0.04] text-ink hover:bg-white/[0.075]',
        )}
      >
        <EyeOff size={15} />
        {on ? 'Uncover' : 'Cover'}
      </button>
      <Popover
        align="end"
        className="w-[340px] p-0"
        trigger={({ toggle: open, open: isOpen }) => (
          <button
            type="button"
            onClick={open}
            aria-expanded={isOpen}
            aria-label="Cover settings"
            data-tip="Cover settings"
            className={cn(
              'grid h-8 w-7 place-items-center rounded-r-[10px] border transition',
              on
                ? 'border-warn/60 bg-warn/20 text-warn hover:bg-warn/30'
                : 'border-line bg-white/[0.04] text-ink-2 hover:bg-white/[0.075]',
            )}
          >
            <ChevronDown size={14} />
          </button>
        )}
      >
        {() => <CoverSettingsPanel />}
      </Popover>
    </div>
  );
}

/** ⌘⇧B / Ctrl+Shift+B toggles the cover from anywhere (not while typing). */
function useCoverShortcut(toggle: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.key.toLowerCase() !== 'b') return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable=true]')) return;
      e.preventDefault();
      toggle();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggle]);
}

const NO_MUSIC = '__none';

function CoverSettingsPanel() {
  const s = useCoverStore(
    useShallow((x) => ({
      image: x.image,
      title: x.title,
      subtitle: x.subtitle,
      countdown: x.countdown,
      musicId: x.musicId,
      volume: x.volume,
      fadeMs: x.fadeMs,
      muteMics: x.muteMics,
    })),
  );
  const set = useCoverStore((x) => x.setCover);
  const tracks = useMediaStore((x) => x.items).filter((m) => m.kind === 'audio');
  const pick = useMediaStore((x) => x.pick);
  const sec = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

  const addMusic = async (): Promise<void> => {
    const added = (await pick()).find((m) => m.kind === 'audio');
    if (added) set({ musicId: added.id });
  };

  return (
    <div className="flex flex-col gap-4 p-3">
      <div>
        <h3 className="text-[12.5px] font-semibold">Cover</h3>
        <p className="mt-0.5 text-[11.5px] text-ink-3">
          Hides Live at once, whatever it shows, until you uncover it. Preview keeps working
          underneath. Shortcut:{' '}
          <kbd className="font-mono whitespace-nowrap text-ink-2">{COVER_SHORTCUT}</kbd>
        </p>
      </div>

      <div className="relative aspect-video overflow-hidden rounded-lg ring-1 ring-line">
        <CoverPicture />
      </div>

      <section className="flex flex-col gap-2">
        <Label>Picture</Label>
        <BackgroundGrid value={s.image} onChange={(image) => set({ image })} noneLabel="Plain" />
      </section>

      <section className="flex flex-col gap-2">
        <Label>Words</Label>
        <TextInput
          value={s.title}
          maxLength={80}
          placeholder="Title (e.g. Be right back)"
          aria-label="Cover title"
          onChange={(e) => set({ title: e.target.value })}
        />
        <TextInput
          value={s.subtitle}
          maxLength={120}
          placeholder="A line under it (optional)"
          aria-label="Cover subtitle"
          onChange={(e) => set({ subtitle: e.target.value })}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-ink-2">“Back in” countdown</span>
          <Segmented
            label="Countdown"
            size="sm"
            value={String(s.countdown)}
            onChange={(v) => set({ countdown: Number(v) as (typeof COVER_COUNTDOWNS)[number] })}
            options={COVER_COUNTDOWNS.map((m) => ({
              value: String(m),
              label: m ? `${m}m` : 'Off',
            }))}
          />
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <Label>Music</Label>
        <div className="flex items-center gap-2">
          <Dropdown
            label="Cover music"
            value={s.musicId ?? NO_MUSIC}
            onChange={(v) => set({ musicId: v === NO_MUSIC ? null : v })}
            options={[
              { value: NO_MUSIC, label: 'No music' },
              ...tracks.map((t) => ({ value: t.id, label: t.name })),
            ]}
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            onClick={() => void addMusic()}
            data-tip="Add a track to Media"
            aria-label="Add music"
            className="grid size-8 shrink-0 place-items-center rounded-[10px] border border-line text-ink-2 hover:text-ink"
          >
            <Plus size={14} />
          </button>
        </div>
        {s.musicId && (
          <Slider
            label="Music volume"
            value={s.volume}
            min={0}
            max={1}
            step={0.01}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(volume) => set({ volume })}
          />
        )}
        {!s.musicId && tracks.length === 0 && (
          <p className="flex items-center gap-1.5 text-[11px] text-ink-3">
            <Music size={12} /> Add a track with + (it joins Media too).
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <Slider
          label="Fade in and out"
          value={s.fadeMs}
          min={0}
          max={3000}
          step={100}
          format={sec}
          onChange={(fadeMs) => set({ fadeMs })}
        />
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[12.5px] font-medium">Mute microphones while covered</div>
            <div className="text-[11px] text-ink-3">
              They come back as they were when you uncover.
            </div>
          </div>
          <Switch
            checked={s.muteMics}
            label="Mute microphones while covered"
            onChange={(muteMics) => set({ muteMics })}
          />
        </div>
      </section>
    </div>
  );
}

const Label = ({ children }: { children: string }) => (
  <h4 className="text-[10.5px] font-semibold tracking-[0.1em] text-ink-3 uppercase">{children}</h4>
);
