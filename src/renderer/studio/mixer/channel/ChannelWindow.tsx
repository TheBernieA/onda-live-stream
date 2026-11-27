import { useEffect, useRef, type PointerEvent } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  LockOpen,
  PanelBottom,
  Power,
  RotateCcw,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import type { Channel } from '../../audio/mixerModel';
import { Button, IconButton } from '../../components/Button';
import { MenuItem, MenuLabel, Popover } from '../../components/Popover';
import { Segmented } from '../../components/Segmented';
import { cn } from '../../lib/cn';
import { applyPreset } from '../../lib/presets';
import {
  closeChannel,
  fitRect,
  MIN_H,
  MIN_W,
  openChannel,
  selectNode,
  setChannelTab,
  setDocked,
  setRect,
  useChannelWindow,
  type ChannelTab,
  type WindowRect,
} from '../../state/channelWindow';
import { useLayoutStore } from '../../state/layout';
import { useMixerStore } from '../../state/mixer';
import { usePresetsStore } from '../../state/presets';
import { resetChannelDynamics, resetChannelEq } from '../../state/deletions';
import { StereoMeter } from '../Meter';
import { StudioSound } from '../StudioSound';
import { DeskView } from './DeskView';
import { DynamicsView } from './DynamicsView';
import { EqBands } from './EqBands';
import { EqGraph } from './EqGraph';
import { setEq } from './eqEdit';
import { InputView } from './InputView';
import { PresetsView } from './PresetsView';

const TABS: { value: ChannelTab; label: string }[] = [
  { value: 'eq', label: 'EQ' },
  { value: 'dynamics', label: 'Dynamics' },
  { value: 'input', label: 'Input' },
  { value: 'presets', label: 'Presets' },
  { value: 'desk', label: 'Desk' },
];

/** Which channel the window shows (and step through them with the arrows). */
function ChannelPicker({ ch }: { ch: Channel }) {
  const channels = useMixerStore((s) => s.channels);
  const i = channels.findIndex((c) => c.id === ch.id);
  const step = (d: number): void => {
    const next = channels[(i + d + channels.length) % channels.length];
    if (next) openChannel(next.id);
  };
  return (
    <div className="flex min-w-0 items-center gap-0.5">
      <IconButton icon={ChevronLeft} size="sm" label="Previous channel" onClick={() => step(-1)} />
      <Popover
        align="start"
        anchorClassName="min-w-0"
        trigger={({ toggle }) => (
          <button
            type="button"
            onClick={toggle}
            className="flex h-7 min-w-0 max-w-[200px] items-center gap-1.5 rounded-md px-2 text-[13px] font-semibold text-ink hover:bg-hover"
          >
            <span className="truncate">{ch.name}</span>
            <ChevronDown size={12} className="shrink-0 text-ink-3" />
          </button>
        )}
      >
        {(close) =>
          channels.map((c) => (
            <MenuItem
              key={c.id}
              label={c.name}
              onSelect={() => {
                openChannel(c.id);
                close();
              }}
            />
          ))
        }
      </Popover>
      <IconButton icon={ChevronRight} size="sm" label="Next channel" onClick={() => step(1)} />
    </div>
  );
}

/** The creator's presets, to apply in one click (managing them is the Presets tab). */
function PresetMenu({ ch }: { ch: Channel }) {
  const presets = usePresetsStore((s) => s.presets);
  return (
    <Popover
      align="end"
      trigger={({ toggle }) => (
        <Button
          size="sm"
          variant="secondary"
          icon={ChevronDown}
          disabled={ch.locked}
          onClick={toggle}
        >
          Preset
        </Button>
      )}
    >
      {(close) => (
        <>
          {presets.length > 0 && <MenuLabel>My presets</MenuLabel>}
          {presets.slice(0, 14).map((p) => (
            <MenuItem
              key={p.id}
              label={p.name}
              onSelect={() => {
                applyPreset(ch.id, p.processing);
                close();
              }}
            />
          ))}
          <MenuItem
            label="Save, import or export presets…"
            onSelect={() => {
              setChannelTab('presets');
              close();
            }}
          />
        </>
      )}
    </Popover>
  );
}

/**
 * The channel window: one channel's processing on a screen of its own. EQ (a graph to drag, over
 * a live spectrum), Dynamics (gate, compressor), Input, Presets and Desk. It floats over the
 * studio, moved by its header and resized from its corner, or docks as the Channel dock.
 */
export function ChannelWindow({ mode }: { mode: 'floating' | 'docked' }) {
  const channelId = useMixerStore((s) => s.editing);
  const ch = useMixerStore((s) => s.channels.find((c) => c.id === s.editing) ?? null);
  const tab = useChannelWindow((s) => s.tab);
  const node = useChannelWindow((s) => s.node);
  const rect = useChannelWindow((s) => s.rect);
  // The studio's strips (spectrum, meters, gain reduction) run with the mixer: when the mixer
  // isn't on screen, this window runs them.
  const mixerShown = useLayoutStore(
    (s) => !s.layout.hidden.includes('mixer') && !s.layout.collapsed.includes('mixer'),
  );
  const move = useRef<{ x: number; y: number; r: WindowRect; kind: 'move' | 'size' } | null>(null);
  const floating = mode === 'floating';

  useEffect(() => {
    if (!floating) return;
    const fit = (): void => {
      const r = useChannelWindow.getState().rect;
      const next = fitRect(r, window.innerWidth, window.innerHeight);
      if (JSON.stringify(next) !== JSON.stringify(r)) setRect(next);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [floating]);

  if (!ch)
    return floating ? null : (
      <div className="flex h-full items-center justify-center p-6 text-center text-[12px] text-ink-3">
        Open a channel’s processing from the mixer (the sliders button on its row).
      </div>
    );

  const startMove = (kind: 'move' | 'size', e: PointerEvent<HTMLElement>): void => {
    if (!floating || e.button !== 0) return;
    if (
      kind === 'move' &&
      (e.target as Element).closest('button,[role="radio"],[role="slider"],input')
    )
      return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    move.current = { x: e.clientX, y: e.clientY, r: useChannelWindow.getState().rect, kind };
  };
  const onMove = (e: PointerEvent<HTMLElement>): void => {
    const m = move.current;
    if (!m) return;
    const dx = e.clientX - m.x;
    const dy = e.clientY - m.y;
    const next =
      m.kind === 'move'
        ? { ...m.r, x: m.r.x + dx, y: m.r.y + dy }
        : { ...m.r, w: Math.max(MIN_W, m.r.w + dx), h: Math.max(MIN_H, m.r.h + dy) };
    setRect(fitRect(next, window.innerWidth, window.innerHeight));
  };
  const endMove = (): void => {
    move.current = null;
  };
  const off = ch.locked;

  return (
    <section
      aria-label={`${ch.name}: channel window`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && floating) closeChannel();
      }}
      className={cn(
        'flex flex-col overflow-hidden',
        floating
          ? 'fixed z-40 rounded-xl border border-line-strong bg-panel shadow-[0_24px_64px_rgb(0_0_0/0.6)]'
          : 'h-full min-w-0 bg-panel',
      )}
      style={floating ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h } : undefined}
    >
      <header
        onPointerDown={(e) => startMove('move', e)}
        onPointerMove={onMove}
        onPointerUp={endMove}
        onPointerCancel={endMove}
        className={cn(
          'flex shrink-0 items-center gap-2 border-b border-line bg-raised px-2',
          // Docked, the panel can be narrow: wrap rather than push buttons out of reach.
          floating ? 'h-11 cursor-grab active:cursor-grabbing' : 'min-h-11 flex-wrap py-1.5',
        )}
      >
        <ChannelPicker ch={ch} />
        <div className="h-2 w-24 shrink-0" data-tip="Level after the fader">
          <StereoMeter tap={ch.id} />
        </div>
        <span className="flex-1" />
        <Segmented<ChannelTab>
          label="Channel window section"
          value={tab}
          options={TABS}
          onChange={setChannelTab}
          size="sm"
        />
        <span className="flex-1" />
        {(tab === 'eq' || tab === 'dynamics') && (
          <button
            type="button"
            disabled={off}
            data-tip={
              tab === 'eq'
                ? 'Put the EQ back as a new channel starts'
                : 'Put the gate and compressor back as a new channel starts'
            }
            onClick={() =>
              void (tab === 'eq' ? resetChannelEq(ch.id) : resetChannelDynamics(ch.id))
            }
            className="flex h-7 items-center gap-1 rounded-md bg-hover px-2 text-xs font-medium text-ink-2 transition hover:text-ink disabled:opacity-40"
          >
            <RotateCcw size={12} />
            Reset
          </button>
        )}
        {tab === 'eq' && (
          <button
            type="button"
            aria-pressed={!ch.eq.on}
            disabled={off}
            data-tip="Hear the channel without its EQ (the cuts stay on), to compare"
            onClick={() => setEq(ch.id, { on: !ch.eq.on })}
            className={cn(
              'flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition disabled:opacity-40',
              ch.eq.on ? 'bg-hover text-ink-2 hover:text-ink' : 'bg-warn text-bg',
            )}
          >
            <Power size={12} />
            Bypass
          </button>
        )}
        <PresetMenu ch={ch} />
        <IconButton
          icon={off ? Lock : LockOpen}
          size="sm"
          active={off}
          label={off ? `Unlock ${ch.name}` : `Lock ${ch.name} (no accidental changes)`}
          onClick={() => useMixerStore.getState().update(ch.id, { locked: !off })}
        />
        {floating && (
          <>
            <span className="mx-0.5 h-5 w-px bg-line-strong" />
            <IconButton
              icon={PanelBottom}
              size="sm"
              label="Dock (as the Channel panel)"
              onClick={() => setDocked(true)}
            />
            <IconButton icon={X} size="sm" label="Close" onClick={closeChannel} />
          </>
        )}
      </header>

      {off && (
        <div className="shrink-0 bg-warn/10 px-3 py-1.5 text-[11px] text-ink-2">
          Locked: its processing stays as it is. Unlock it to change anything.
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-3 overflow-auto p-3">
        {tab === 'eq' && (
          <div
            className={cn('flex min-h-0 min-w-0 flex-1 gap-3', floating ? 'flex-col' : 'flex-row')}
          >
            <div className="min-h-[120px] min-w-0 flex-1">
              <EqGraph ch={ch} node={node} onSelect={selectNode} disabled={off} />
            </div>
            <EqBands c={ch} node={node} onSelect={selectNode} compact={!floating} />
          </div>
        )}
        {tab === 'dynamics' && <DynamicsView ch={ch} />}
        {tab === 'input' && <InputView ch={ch} />}
        {tab === 'presets' && <PresetsView ch={ch} />}
        {tab === 'desk' && <DeskView ch={ch} />}
      </div>

      {floating && (
        <div
          aria-hidden
          onPointerDown={(e) => startMove('size', e)}
          onPointerMove={onMove}
          onPointerUp={endMove}
          onPointerCancel={endMove}
          className="absolute right-0 bottom-0 size-4 cursor-nwse-resize text-ink-3"
        >
          <svg width="16" height="16" viewBox="0 0 16 16">
            <path d="M12 6 6 12M12 10l-2 2" stroke="currentColor" strokeWidth="1.25" fill="none" />
          </svg>
        </div>
      )}
      {!mixerShown && channelId && <StudioSound />}
    </section>
  );
}

/** The floating window (mounted once in the app; nothing while docked or closed). */
export function FloatingChannelWindow() {
  const open = useMixerStore((s) => !!s.editing);
  const docked = useChannelWindow((s) => s.docked);
  return open && !docked ? <ChannelWindow mode="floating" /> : null;
}

/** The Channel dock's body. */
export function ChannelDock() {
  return <ChannelWindow mode="docked" />;
}

/**
 * The Channel dock's header button: float the window again. In the dock's own header so it's
 * always within reach, however narrow the panel, and even with no channel open (then it opens
 * the first one, so the floating window has something to show).
 */
export function ChannelActions() {
  return (
    <IconButton
      icon={SquareArrowOutUpRight}
      size="sm"
      label="Float as a window"
      onClick={() => {
        const mixer = useMixerStore.getState();
        const first = mixer.channels[0];
        if (!mixer.editing && first) mixer.edit(first.id);
        setDocked(false);
      }}
    />
  );
}
