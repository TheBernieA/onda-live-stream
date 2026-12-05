import { useEffect } from 'react';
import { ChevronRight, Plus, ThumbsUp, Users } from 'lucide-react';
import { PlatformMark } from '../components/PlatformMark';
import { Switch } from '../components/Switch';
import { liveStatsProblem, useLiveStatsStore, youtubeProblem } from '../state/liveStats';
import { cn } from '../lib/cn';
import { MAX_DESTINATIONS, PLATFORMS } from '../platforms/platforms';
import { useLayoutStore } from '../state/layout';
import { useStudioStore, type Destination } from '../state/studio';
import { useUiStore } from '../state/ui';
import { useSessionStore } from '../state/session';
import { useStreamKeysStore } from '../state/streamKeys';

/** Viewers and likes come from each platform once it's signed in (platform sign-in is planned). */
const SIGN_IN_HINT = 'Viewers and likes appear once Onda can sign in to this platform (soon)';

/**
 * Your channels, in the top bar: a summary button (logos, how many are on, an arrow) that slides
 * the channels out to the right, and back to the left. Open or folded is remembered.
 */
export function ChannelsStrip() {
  const open = useLayoutStore((s) => s.channelsBar);
  const toggle = useLayoutStore((s) => s.toggleChannelsBar);
  const destinations = useStudioStore((s) => s.destinations);
  const openDialog = useUiStore((s) => s.openDestinationDialog);
  const on = destinations.filter((d) => d.enabled);

  return (
    <div className="no-drag flex min-w-0 items-center gap-1.5">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? 'Fold channels away' : 'Show channels'}
        className={cn(
          'flex h-8 shrink-0 items-center gap-2 rounded-[10px] border px-2.5 text-[12.5px] font-medium transition',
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
              {(on.length ? on : destinations).slice(0, 3).map((d) => (
                <PlatformMark
                  key={d.id}
                  platform={d.platform}
                  size={18}
                  className="ring-2 ring-bg"
                />
              ))}
            </span>
            <span className="text-ink-2">{on.length} on</span>
          </>
        )}
        <ChevronRight
          size={14}
          className={cn('text-ink-3 transition-transform duration-300', open && 'rotate-180')}
        />
      </button>

      {/* Slides open left to right, and closed right to left (a grid column from 0 to its content). */}
      <div
        className={cn(
          'grid min-w-0 transition-[grid-template-columns,opacity] duration-300 ease-out',
          open ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0',
        )}
        aria-hidden={!open}
      >
        <div className="min-w-0 overflow-hidden">
          <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {destinations.map((d) => (
              <ChannelChip key={d.id} d={d} tabbable={open} />
            ))}
            {destinations.length < MAX_DESTINATIONS && (
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => openDialog({})}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-[10px] border border-dashed border-line-strong px-2.5 text-[12px] whitespace-nowrap text-ink-3 transition hover:border-accent/50 hover:text-ink"
              >
                <Plus size={13} />
                {destinations.length ? 'Add' : 'Add channel'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The dot on a channel's mark: off, on, or (while streaming) connecting, live or failed. */
const DOT = {
  off: 'bg-ink-3',
  on: 'bg-ok/60',
  connecting: 'bg-warn',
  ok: 'bg-ok',
  failed: 'bg-live',
} as const;

function ChannelChip({ d, tabbable }: { d: Destination; tabbable: boolean }) {
  const update = useStudioStore((s) => s.updateDestination);
  const live = useSessionStore((s) =>
    s.status?.streaming ? s.status.destinations.find((x) => x.id === d.id) : undefined,
  );
  const dot = !d.enabled ? 'off' : (live?.state ?? 'on');
  const openDialog = useUiStore((s) => s.openDestinationDialog);
  const name = useChannelName(d);
  // The channel its key streams to (YouTube), for its own viewers and likes.
  const keyChannel = useStreamKeysStore((s) => {
    const k = s.channels[d.id];
    return k?.state === 'channel' ? k.id : undefined;
  });
  return (
    <div
      className={cn(
        'surface-raised flex h-9 shrink-0 items-center gap-2 rounded-[10px] py-0.5 pr-1.5 pl-1 transition',
        !d.enabled && 'opacity-55',
      )}
    >
      <button
        type="button"
        tabIndex={tabbable ? 0 : -1}
        onClick={() => openDialog({ id: d.id })}
        className="flex items-center gap-2 text-left"
        data-tip={
          live?.state === 'failed'
            ? `Didn’t connect: ${live.reason ?? 'check its key'}`
            : 'Edit channel'
        }
      >
        <span className="relative">
          <PlatformMark platform={d.platform} size={22} />
          <span
            className={cn(
              'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-panel',
              DOT[dot],
            )}
          />
        </span>
        <span className="flex flex-col leading-none">
          <span className="max-w-28 truncate text-[12px] font-semibold">{name}</span>
          {PLATFORMS[d.platform].hasTitle ? (
            <Readings
              platform={d.platform}
              onPage={d.platform !== 'facebook' || !!d.page}
              channelId={d.platform === 'facebook' ? d.page?.id : keyChannel}
            />
          ) : (
            <span className="mt-0.5 text-[10.5px] text-ink-3">{d.enabled ? 'Ready' : 'Off'}</span>
          )}
        </span>
      </button>
      <Switch
        size="sm"
        checked={d.enabled}
        label={`Stream to ${name}`}
        onChange={(enabled) => update(d.id, { enabled })}
      />
    </div>
  );
}

/**
 * The channel's own name when Onda knows whose channel the key opens (a connected YouTube
 * channel); otherwise the destination's name.
 */
function useChannelName(d: Destination): string {
  const signIn = PLATFORMS[d.platform].info.signIn === 'youtube';
  const found = useStreamKeysStore((s) => (signIn ? s.channels[d.id] : undefined));
  const identify = useStreamKeysStore((s) => s.identify);
  useEffect(() => {
    if (signIn) void identify([d.id]);
  }, [d.id, signIn, identify]);
  return found?.state === 'channel' ? found.name : d.name;
}

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const shown = (n: number | null | undefined): string => (n == null ? '—' : compact.format(n));

/** Viewers and likes under a channel's name: live from its platform once signed in. */
function Readings({
  platform,
  onPage,
  channelId,
}: {
  platform: Destination['platform'];
  /** Facebook: it goes live on a Page Onda manages (a pasted key has no readings). */
  onPage: boolean;
  /** Its own channel (YouTube: the key's channel; Facebook: its Page): its numbers, not the total. */
  channelId: string | undefined;
}) {
  const stats = useLiveStatsStore((s) =>
    platform === 'youtube' || (platform === 'facebook' && onPage) ? s.stats[platform] : undefined,
  );
  // Its channel's own readings; the platform's total only when there's no breakdown.
  const own = stats?.byChannel ? (channelId ? stats.byChannel[channelId] : undefined) : stats;
  const live = stats?.state === 'live' && own !== undefined;
  const problem = liveStatsProblem(stats);
  const seen = platform === 'youtube' ? youtubeProblem(stats) : null;
  const tip =
    platform === 'facebook'
      ? !onPage
        ? 'Pick the Page it goes live on (in the destination) to see viewers and reactions'
        : live
          ? 'Watching now · reactions (Facebook, every 15 s)'
          : (problem ?? 'Viewers and reactions show while you’re live')
      : platform !== 'youtube'
        ? SIGN_IN_HINT
        : seen
          ? `${seen.title}. ${seen.body}`
          : live
            ? 'Watching now · likes (YouTube, every 30 s)'
            : (problem ?? 'Viewers and likes show while you’re live');
  return (
    <span
      className={cn(
        'mt-0.5 flex items-center gap-2 text-[10.5px]',
        stats?.state === 'otherChannel' || seen ? 'text-warn' : 'text-ink-3',
      )}
      data-tip={tip}
    >
      <span className="flex items-center gap-0.5 tabular-nums">
        <Users size={10} /> {live ? shown(own.viewers) : '—'}
      </span>
      <span className="flex items-center gap-0.5 tabular-nums">
        <ThumbsUp size={10} /> {live ? shown(own.likes) : '—'}
      </span>
    </span>
  );
}
