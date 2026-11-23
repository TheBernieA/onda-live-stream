import { Layers, Plus } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { SOURCE_KINDS } from './catalog';

/** The ones people add first, one click away. */
const QUICK = ['camera', 'screen', 'window', 'image', 'web', 'text'];
const quick = SOURCE_KINDS.filter((k) => QUICK.includes(k.id));

/** The scene's sources (none yet: sources are on their way), and the way to add one. */
export function SourcesDock() {
  const scene = useStudioStore((s) =>
    s.scenes.find((x) => x.id === (s.studioMode ? s.previewSceneId : s.activeSceneId)),
  );
  const open = useUiStore((s) => s.openSourcePicker);
  return (
    <div className="flex h-full flex-col gap-2.5 p-3">
      <div className="flex items-center gap-2.5 px-0.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[10px] border border-line-strong bg-raised shadow-(--edge)">
          <Layers size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-medium">
            No sources in {scene?.name ?? 'this scene'}
          </div>
          <div className="text-[11.5px] text-ink-3">Add a camera, screen, media or an overlay.</div>
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-1.5">
        {quick.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => open(k.id)}
            className="surface-raised flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11.5px] text-ink-2 transition hover:border-line-strong hover:text-ink"
          >
            <k.icon size={14} className="shrink-0 text-ink-3" strokeWidth={1.8} />
            <span className="truncate">{k.name.split(' /')[0]}</span>
          </button>
        ))}
      </div>
      <Button size="sm" variant="ghost" icon={Plus} onClick={() => open()} className="self-start">
        All sources
      </Button>
    </div>
  );
}

export function SourcesActions() {
  const open = useUiStore((s) => s.openSourcePicker);
  return <IconButton icon={Plus} label="Add source" size="sm" onClick={() => open()} />;
}
