import { openChannel } from '../state/channelWindow';
import type { DragEvent, ReactNode } from 'react';
import {
  Disc3,
  Headphones,
  Lock,
  LockOpen,
  Mic,
  Monitor,
  SlidersHorizontal,
  TriangleAlert,
  UserRound,
  Volume2,
  VolumeX,
  type LucideIcon,
  GripVertical,
} from 'lucide-react';
import { formatDb } from '../audio/levels';
import { BUS_INFO, BUSES, type Channel, type InputKind } from '../audio/mixerModel';
import { cn } from '../lib/cn';
import { useMixerStore } from '../state/mixer';
import { Fader } from './Fader';

const KIND_ICON: Record<InputKind, LucideIcon> = {
  mic: Mic,
  desktop: Monitor,
  media: Disc3,
  guest: UserRound,
};

const FX: { key: 'eq' | 'comp' | 'gate'; short: string; name: string }[] = [
  { key: 'eq', short: 'EQ', name: 'Equaliser' },
  { key: 'comp', short: 'CMP', name: 'Compressor' },
  { key: 'gate', short: 'GT', name: 'Noise gate' },
];

/** One input as a row: name and level, then mute, solo, fader over meter, and buses. */
/** Dragging rows into another order (MixerDock). */
export interface RowDrag {
  dragging: boolean;
  /** A drop line above (true) or below (false) this row; null: none. */
  dropLine: boolean | null;
  onDragStart: () => void;
  onDragOver: (above: boolean) => void;
  onDrop: (above: boolean) => void;
  onDragEnd: () => void;
}

const isAbove = (e: DragEvent<HTMLElement>): boolean => {
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientY < r.top + r.height / 2;
};

export function ChannelRow({ ch, drag }: { ch: Channel; drag?: RowDrag }) {
  const update = useMixerStore((s) => s.update);
  const Icon = KIND_ICON[ch.kind];
  return (
    // A container: in a narrow mixer the quick effect toggles step aside (they're also in
    // the processing popup), so the fader and buses always fit.
    <div
      onDragOver={
        drag
          ? (e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              drag.onDragOver(isAbove(e));
            }
          : undefined
      }
      onDrop={
        drag
          ? (e) => {
              e.preventDefault();
              drag.onDrop(isAbove(e));
            }
          : undefined
      }
      className={cn(
        'surface-raised @container relative flex flex-col gap-1.5 rounded-xl px-2.5 py-2 transition-opacity',
        drag?.dragging && 'opacity-40',
      )}
    >
      {drag?.dropLine != null && (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-2 h-0.5 rounded-full bg-accent',
            drag.dropLine ? '-top-1' : '-bottom-1',
          )}
        />
      )}
      <div className="flex items-center gap-2">
        {drag && (
          // Only the grip drags: dragging a fader must stay a fader move.
          <span
            draggable
            role="button"
            tabIndex={-1}
            aria-label={`Drag ${ch.name} to reorder`}
            data-tip="Drag to reorder"
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', ch.id);
              const row = e.currentTarget.closest('.surface-raised');
              if (row instanceof HTMLElement) e.dataTransfer.setDragImage(row, 16, 16);
              drag.onDragStart();
            }}
            onDragEnd={drag.onDragEnd}
            className="-ml-1 grid h-5 w-3.5 shrink-0 cursor-grab place-items-center text-ink-3 hover:text-ink-2 active:cursor-grabbing"
          >
            <GripVertical size={13} />
          </span>
        )}
        <Icon size={13} className="shrink-0 text-ink-3" />
        <span className="min-w-0 truncate text-[12.5px] font-medium">{ch.name}</span>
        <span
          className={cn(
            'shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums',
            ch.muted ? 'text-live' : 'text-ink-3',
          )}
        >
          {formatDb(ch.volumeDb ?? -Infinity)} dB
        </span>
        <span className="flex-1" />
        <div className="hidden shrink-0 gap-1 @[340px]:flex">
          {FX.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={ch[f.key].on}
              aria-label={f.name}
              data-tip={f.name}
              data-tip-side="top"
              disabled={ch.locked}
              onClick={() => update(ch.id, { [f.key]: { ...ch[f.key], on: !ch[f.key].on } })}
              className={cn(
                'h-[18px] rounded-[5px] px-1.5 font-mono text-[9px] font-bold transition disabled:cursor-not-allowed disabled:opacity-60',
                ch[f.key].on
                  ? 'bg-white/[0.14] text-ink'
                  : 'bg-white/[0.04] text-ink-3 hover:text-ink-2',
              )}
            >
              {f.short}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label={`Processing for ${ch.name}`}
          data-tip="Processing: EQ, dynamics, presets, desk"
          data-tip-side="top"
          onClick={() => openChannel(ch.id)}
          className="grid size-6 shrink-0 place-items-center rounded-md text-ink-3 transition hover:bg-white/10 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <SlidersHorizontal size={13} />
        </button>
        <LockButton
          locked={ch.locked}
          name={ch.name}
          onChange={(locked) => update(ch.id, { locked })}
        />
      </div>
      <div className="flex items-center gap-1.5">
        <Toggle
          on={ch.muted}
          tone="live"
          label={ch.muted ? 'Unmute' : 'Mute'}
          disabled={ch.locked}
          onClick={() => update(ch.id, { muted: !ch.muted })}
        >
          {ch.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </Toggle>
        <Toggle
          on={ch.solo}
          tone="solo"
          label="Solo: only soloed channels in your headphones (the stream is unchanged)"
          disabled={ch.locked}
          onClick={() => update(ch.id, { solo: !ch.solo })}
        >
          <Headphones size={13} />
        </Toggle>
        <Fader
          label={`${ch.name} level`}
          db={ch.volumeDb}
          meter={ch.id}
          disabled={ch.locked}
          onChange={(volumeDb) => update(ch.id, { volumeDb })}
        />
        <div className="flex shrink-0 gap-0.5">
          {BUSES.map((b) => (
            <Toggle
              key={b}
              on={ch.buses[b]}
              tone="bus"
              label={`${BUS_INFO[b].name} (${ch.buses[b] ? 'on' : 'off'}): ${BUS_INFO[b].hint}`}
              disabled={ch.locked}
              onClick={() => update(ch.id, { buses: { ...ch.buses, [b]: !ch.buses[b] } })}
              small
            >
              {BUS_INFO[b].short}
            </Toggle>
          ))}
        </div>
      </div>
      {ch.kind === 'desktop' && <DesktopAudioNote />}
    </div>
  );
}

/** Why desktop audio is silent, and where to fix it (the mixer row and Settings › Audio). */
export function DesktopAudioNote() {
  const problem = useMixerStore((s) => s.desktopProblem);
  if (!problem) return null;
  return (
    <div className="flex items-center gap-2 rounded-md bg-warn/10 px-2 py-1.5 text-[11.5px] text-warn">
      <TriangleAlert size={12} className="shrink-0" />
      <span className="min-w-0 flex-1">
        {problem === 'permission'
          ? 'Silent: allow Onda to record system audio (Screen & System Audio Recording › System Audio Recording Only), then reopen Onda.'
          : 'This computer can’t share its sound with Onda (macOS 14.2 or later is needed).'}
      </span>
      {problem === 'permission' && window.onda.platform === 'darwin' && (
        <button
          type="button"
          onClick={() => void window.onda.openSoundPrivacy()}
          className="shrink-0 rounded-md px-1.5 py-0.5 font-medium text-ink hover:bg-white/10"
        >
          Open Settings
        </button>
      )}
    </div>
  );
}

/** The stream bus: what viewers and the recording hear, with its limiter. */
export function MasterRow() {
  const master = useMixerStore((s) => s.master);
  const updateMaster = useMixerStore((s) => s.updateMaster);
  const listening = useMixerStore((s) => s.listening);
  const setListening = useMixerStore((s) => s.setListening);
  return (
    <div className="@container relative flex flex-col gap-1.5 overflow-hidden rounded-xl border border-line-strong bg-raised px-2.5 py-2 shadow-(--edge)">
      <div className="flex items-center gap-2">
        <span className="text-[12.5px] font-semibold">Master</span>
        <span
          className={cn(
            'shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums',
            master.muted ? 'text-live' : 'text-ink-3',
          )}
        >
          {formatDb(master.volumeDb ?? -Infinity)} dB
        </span>
        <span className="hidden truncate text-[11px] text-ink-3 @[360px]:inline">
          · stream and recording
        </span>
        <span className="flex-1" />
        <button
          type="button"
          aria-pressed={master.limiter.on}
          data-tip={`Nothing louder than ${master.limiter.ceilingDb} dB`}
          data-tip-side="top"
          disabled={master.locked}
          onClick={() => updateMaster({ limiter: { ...master.limiter, on: !master.limiter.on } })}
          className={cn(
            'h-[18px] rounded-[5px] px-1.5 font-mono text-[9px] font-bold transition disabled:cursor-not-allowed disabled:opacity-60',
            master.limiter.on ? 'bg-white/[0.14] text-ink' : 'bg-white/[0.04] text-ink-3',
          )}
        >
          LIMIT {master.limiter.ceilingDb} dB
        </button>
        <LockButton
          locked={master.locked}
          name="Master"
          onChange={(locked) => updateMaster({ locked })}
        />
      </div>
      <div className="flex items-center gap-1.5">
        <Toggle
          on={master.muted}
          tone="live"
          label={master.muted ? 'Unmute the stream' : 'Mute the stream'}
          disabled={master.locked}
          onClick={() => updateMaster({ muted: !master.muted })}
        >
          {master.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </Toggle>
        <Toggle
          on={listening}
          tone="solo"
          label={
            listening
              ? 'Stop listening'
              : 'Listen on your headphones (bus A, or the soloed channels). Use headphones: speakers feed back.'
          }
          onClick={() => setListening(!listening)}
        >
          <Headphones size={13} />
        </Toggle>
        <Fader
          label="Master level"
          db={master.volumeDb}
          meter="master"
          disabled={master.locked}
          onChange={(volumeDb) => updateMaster({ volumeDb })}
        />
      </div>
    </div>
  );
}

function Toggle({
  on,
  tone,
  label,
  onClick,
  small,
  disabled = false,
  children,
}: {
  on: boolean;
  /** 'bus': a routing key with an LED, green when sending, red when not. */
  tone: 'live' | 'solo' | 'bus';
  label: string;
  onClick: () => void;
  small?: boolean;
  /** Locked strip: shows its state, takes no clicks. */
  disabled?: boolean;
  children: ReactNode;
}) {
  const active = {
    live: 'bg-live text-white',
    solo: 'bg-solo text-black',
    bus: 'bg-ok/20 text-ok ring-1 ring-ok/45 ring-inset',
  }[tone];
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      data-tip={disabled ? `${label} (locked)` : label}
      data-tip-side="top"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'relative grid shrink-0 place-items-center rounded-md font-bold transition disabled:cursor-not-allowed',
        small ? 'h-6 w-6 pt-0.5 text-[9.5px]' : 'size-6',
        on ? active : 'bg-white/[0.05] text-ink-3',
        !on && !disabled && 'hover:bg-white/10 hover:text-ink',
        disabled && 'opacity-60',
      )}
    >
      {tone === 'bus' && (
        // The LED: green while this input goes to the bus, red while it doesn't.
        <span
          aria-hidden
          className={cn(
            'absolute top-[3px] left-1/2 size-[3px] -translate-x-1/2 rounded-full',
            on ? 'bg-ok' : 'bg-live',
          )}
        />
      )}
      {children}
    </button>
  );
}

/** Locks a strip: its controls stop taking clicks, drags, the wheel and keys. */
function LockButton({
  locked,
  name,
  onChange,
}: {
  locked: boolean;
  name: string;
  onChange: (locked: boolean) => void;
}) {
  const Icon = locked ? Lock : LockOpen;
  return (
    <button
      type="button"
      aria-pressed={locked}
      aria-label={locked ? `Unlock ${name}` : `Lock ${name}`}
      data-tip={locked ? `Unlock ${name}` : `Lock ${name} against accidental changes`}
      data-tip-side="top"
      onClick={() => onChange(!locked)}
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-md transition',
        locked ? 'bg-warn/15 text-warn' : 'text-ink-3 hover:bg-white/10 hover:text-ink',
      )}
    >
      <Icon size={13} />
    </button>
  );
}
