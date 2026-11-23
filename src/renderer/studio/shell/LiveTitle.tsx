import { Captions, Check, Link2 } from 'lucide-react';
import { Badge, FeatureBadge } from '../components/Badge';
import { Popover } from '../components/Popover';
import { PlatformMark } from '../components/PlatformMark';
import { Switch } from '../components/Switch';
import { cn } from '../lib/cn';
import { PLATFORMS, tightestLimit, titleFits, titleLength } from '../platforms/platforms';
import { useStudioStore } from '../state/studio';

/**
 * The live title, written once in the top bar for every platform. The popover shows how it fits
 * each destination's limit and which destinations take it.
 */
export function LiveTitle() {
  const title = useStudioStore((s) => s.title);
  const setTitle = useStudioStore((s) => s.setTitle);
  const destinations = useStudioStore((s) => s.destinations);
  const update = useStudioStore((s) => s.updateDestination);

  const synced = destinations.filter(
    (d) => d.enabled && d.syncTitle && PLATFORMS[d.platform].hasTitle,
  );
  const platforms = synced.map((d) => d.platform);
  const limit = tightestLimit(platforms);
  const length = titleLength(title);
  const over = titleFits(title, platforms).some((f) => f.over);

  return (
    <Popover
      className="w-[420px] p-0"
      trigger={({ toggle, open }) => (
        <div
          className={cn(
            'no-drag flex h-9 w-[clamp(240px,34vw,520px)] items-center gap-2 rounded-xl border bg-raised/70 pr-1.5 pl-3 transition',
            open
              ? 'border-accent/60 ring-3 ring-accent/15'
              : 'border-line hover:border-line-strong',
            over && 'border-warn/60',
          )}
        >
          <Captions size={15} className="shrink-0 text-ink-3" />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={() => !open && toggle()}
            placeholder="What’s your stream about?"
            aria-label="Live title"
            maxLength={500}
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] font-medium outline-none placeholder:text-ink-3 placeholder:font-normal"
          />
          {limit !== undefined && (
            <span
              className={cn(
                'font-mono text-[10.5px] tabular-nums',
                over ? 'text-warn' : 'text-ink-3',
              )}
            >
              {length}/{limit}
            </span>
          )}
          <button
            type="button"
            onClick={toggle}
            aria-label="Where the title goes"
            className="flex items-center -space-x-1.5 rounded-lg px-1 py-1 hover:bg-white/[0.06]"
          >
            {synced.length === 0 ? (
              <span className="px-1 text-[11px] text-ink-3">All platforms</span>
            ) : (
              synced
                .slice(0, 4)
                .map((d) => (
                  <PlatformMark
                    key={d.id}
                    platform={d.platform}
                    size={18}
                    className="ring-2 ring-raised"
                  />
                ))
            )}
          </button>
        </div>
      )}
    >
      {() => (
        <div>
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <span className="text-[13px] font-semibold">Live title</span>
            <FeatureBadge id="title" />
          </div>
          {destinations.length === 0 ? (
            <p className="px-4 py-4 text-xs leading-relaxed text-ink-3">
              Add a destination and your title goes to every platform at once.
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5 p-2">
              {destinations.map((d) => {
                const info = PLATFORMS[d.platform];
                const fit = titleFits(title, [d.platform])[0];
                return (
                  <li
                    key={d.id}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.03]"
                  >
                    <PlatformMark platform={d.platform} size={26} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">{d.name}</div>
                      <div className="text-[11.5px] text-ink-3">
                        {!info.hasTitle
                          ? 'No title on this kind of server'
                          : fit?.limit
                            ? fit.over
                              ? `${fit.length - fit.limit} characters too long`
                              : `Fits · up to ${fit.limit} characters`
                            : 'Fits'}
                      </div>
                    </div>
                    {info.hasTitle ? (
                      <>
                        {fit?.over ? (
                          <Badge tone="warn">Too long</Badge>
                        ) : (
                          d.syncTitle && title.trim() && <Check size={15} className="text-ok" />
                        )}
                        <Switch
                          size="sm"
                          checked={d.syncTitle}
                          label={`Use this title on ${d.name}`}
                          onChange={(syncTitle) => update(d.id, { syncTitle })}
                        />
                      </>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex items-center gap-2 border-t border-line px-4 py-2.5 text-[11.5px] text-ink-3">
            <Link2 size={13} />
            Sign in to your platforms to apply it automatically. Coming soon.
          </div>
        </div>
      )}
    </Popover>
  );
}
