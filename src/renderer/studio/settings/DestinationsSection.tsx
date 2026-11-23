import { useEffect } from 'react';
import { KeyRound, Pencil, Plus, Trash } from 'lucide-react';
import { Badge } from '../components/Badge';
import { Button, IconButton } from '../components/Button';
import { PlatformMark } from '../components/PlatformMark';
import { Switch } from '../components/Switch';
import { MAX_DESTINATIONS } from '../platforms/PlatformChoices';
import { PLATFORMS } from '../platforms/platforms';
import { useStreamKeysStore } from '../state/streamKeys';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { PageHeader } from './parts';

export function DestinationsSection() {
  const destinations = useStudioStore((s) => s.destinations);
  const update = useStudioStore((s) => s.updateDestination);
  const remove = useStudioStore((s) => s.removeDestination);
  const saved = useStreamKeysStore((s) => s.saved);
  const refresh = useStreamKeysStore((s) => s.refresh);
  const forget = useStreamKeysStore((s) => s.forget);
  const open = useUiStore((s) => s.openDestinationDialog);
  const ids = destinations.map((d) => d.id).join(',');

  useEffect(() => {
    void refresh(ids ? ids.split(',') : []);
  }, [ids, refresh]);

  return (
    <>
      <div className="flex items-start justify-between gap-6">
        <PageHeader title="Destinations">
          Where your stream goes. Every destination that’s on gets the same stream at the same time,
          and if one drops the others carry on. Up to {MAX_DESTINATIONS}.
        </PageHeader>
        <Button
          variant="primary"
          icon={Plus}
          onClick={() => open({})}
          disabled={destinations.length >= MAX_DESTINATIONS}
        >
          Add destination
        </Button>
      </div>
      <ul className="flex flex-col gap-3">
        {destinations.map((d) => {
          const info = PLATFORMS[d.platform];
          const needsKey = info.server !== 'address';
          return (
            <li
              key={d.id}
              className="flex items-center gap-4 rounded-2xl border border-line bg-panel p-4"
            >
              <PlatformMark platform={d.platform} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold">{d.name}</div>
                <div className="mt-0.5 flex items-center gap-2 truncate text-xs text-ink-3">
                  {info.name}
                  {d.url && <span className="truncate font-mono text-[11px]">{d.url}</span>}
                </div>
              </div>
              {needsKey &&
                (saved[d.id] ? (
                  <Badge tone="ok">
                    <KeyRound size={10} /> Key saved
                  </Badge>
                ) : (
                  <Badge tone="warn">No key</Badge>
                ))}
              <Switch
                checked={d.enabled}
                label={`Stream to ${d.name}`}
                onChange={(enabled) => update(d.id, { enabled })}
              />
              <IconButton icon={Pencil} label="Edit" onClick={() => open({ id: d.id })} />
              <IconButton
                icon={Trash}
                label="Remove destination"
                onClick={() => {
                  void forget(d.id);
                  remove(d.id);
                }}
              />
            </li>
          );
        })}
        {destinations.length === 0 && (
          <li className="rounded-2xl border border-dashed border-line-strong p-10 text-center">
            <div className="text-[13px] text-ink-3">No destinations yet.</div>
            <Button variant="primary" icon={Plus} className="mt-4" onClick={() => open({})}>
              Add destination
            </Button>
          </li>
        )}
      </ul>
    </>
  );
}
