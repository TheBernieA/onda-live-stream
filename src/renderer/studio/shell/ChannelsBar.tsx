import { ChevronDown, Plus, ThumbsUp, Users } from 'lucide-react';
import { PlatformMark } from '../components/PlatformMark';
import { Switch } from '../components/Switch';
import { cn } from '../lib/cn';
import { MAX_DESTINATIONS, PLATFORMS } from '../platforms/platforms';
import { useLayoutStore } from '../state/layout';
import { useStudioStore, type Destination } from '../state/studio';
import { useUiStore } from '../state/ui';

/** Viewers and likes come from each platform once it's signed in (platform sign-in is planned). */
const SIGN_IN_HINT = 'Viewers and likes appear once Onda can sign in to this platform (soon)';

/** The channels you stream to, each with its audience, in a row you can fold away. */
export function ChannelsBar() {
  const open = useLayoutStore((s) => s.channelsBar);
  const destinations = useStudioStore((s) => s.destinations);
  const openDialog = useUiStore((s) => s.openDestinationDialog);
  if (!open) return null;
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 overflow-x-auto pr-2 pb-2">
      {destinations.map((d) => (
        <ChannelChip key={d.id} d={d} />
      ))}
      {destinations.length < MAX_DESTINATIONS && (
        <button
          type="button"
          onClick={() => openDialog({})}
          className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-dashed border-line-strong px-3 text-[12.5px] text-ink-3 transition hover:border-accent/50 hover:bg-accent/[0.05] hover:text-ink"
        >
          <Plus size={14} />
          {destinations.length
            ? 'Add channel'
            : 'Add your first channel: YouTube, Twitch, Facebook, Kick or any server'}
        </button>
      )}
    </div>
  );
}

function ChannelChip({ d }: { d: Destination }) {
  const update = useStudioStore((s) => s.updateDestination);
  const openDialog = useUiStore((s) => s.openDestinationDialog);
  return (
    <div
      className={cn(
        'surface-raised flex h-10 shrink-0 items-center gap-2.5 rounded-xl py-1 pr-2 pl-1.5 transition',
        !d.enabled && 'opacity-55',
      )}
    >
      <button
        type="button"
        onClick={() => openDialog({ id: d.id })}
        className="flex items-center gap-2.5 text-left"
        title="Edit channel"
      >
        <span className="relative">
          <PlatformMark platform={d.platform} size={26} />
          <span
            className={cn(
              'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-panel',
              d.enabled ? 'bg-ok' : 'bg-ink-3',
            )}
          />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="max-w-36 truncate text-[12.5px] font-semibold">{d.name}</span>
          {PLATFORMS[d.platform].hasTitle ? (
            <span className="flex items-center gap-2.5 text-[11px] text-ink-3" title={SIGN_IN_HINT}>
              <span className="flex items-center gap-1">
                <Users size={11} /> —
              </span>
              <span className="flex items-center gap-1">
                <ThumbsUp size={11} /> —
              </span>
            </span>
          ) : (
            <span className="text-[11px] text-ink-3">{d.enabled ? 'Ready' : 'Off'}</span>
          )}
        </span>
      </button>
      <Switch
        size="sm"
        checked={d.enabled}
        label={`Stream to ${d.name}`}
        onChange={(enabled) => update(d.id, { enabled })}
      />
    </div>
  );
}

/** In the top bar: your channels at a glance; opens or folds the channels row. */
export function ChannelsToggle() {
  const open = useLayoutStore((s) => s.channelsBar);
  const toggle = useLayoutStore((s) => s.toggleChannelsBar);
  const destinations = useStudioStore((s) => s.destinations);
  const on = destinations.filter((d) => d.enabled);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={open}
      aria-label={open ? 'Hide channels' : 'Show channels'}
      className={cn(
        'no-drag flex h-8 items-center gap-2 rounded-[10px] border px-2.5 text-[12.5px] font-medium transition',
        open
          ? 'border-line-strong bg-white/[0.06]'
          : 'border-line bg-white/[0.03] hover:bg-white/[0.06]',
      )}
    >
      {destinations.length === 0 ? (
        <span className="text-ink-2">Channels</span>
      ) : (
        <>
          <span className="flex -space-x-1.5">
            {(on.length ? on : destinations).slice(0, 4).map((d) => (
              <PlatformMark key={d.id} platform={d.platform} size={18} className="ring-2 ring-bg" />
            ))}
          </span>
          <span className="text-ink-2">{on.length} on</span>
        </>
      )}
      <ChevronDown
        size={14}
        className={cn('text-ink-3 transition-transform', open && 'rotate-180')}
      />
    </button>
  );
}
