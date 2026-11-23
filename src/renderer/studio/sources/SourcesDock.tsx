import { Eye, EyeOff, Image, Plus, Trash, Type, Video } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { cn } from '../lib/cn';
import type { SceneItem } from '../scenes/sceneItems';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { TEMPLATES } from '../text/templates';
import { SOURCE_KINDS } from './catalog';

const NO_ITEMS: SceneItem[] = [];
/** The ones people add first, one click away. */
const QUICK = ['camera', 'screen', 'window', 'image', 'web', 'text'];
const quick = SOURCE_KINDS.filter((k) => QUICK.includes(k.id));

const labelOf = (it: SceneItem): string =>
  it.type === 'media' ? it.name : it.title || TEMPLATES[it.template].name;

/** What the scene being worked on holds (front first), and the ways to add more. */
export function SourcesDock() {
  const studioMode = useStudioStore((s) => s.studioMode);
  const sceneId = useStudioStore((s) => (s.studioMode ? s.previewSceneId : s.activeSceneId));
  const scene = useStudioStore((s) => s.scenes.find((x) => x.id === sceneId));
  const items = useStudioStore((s) => s.items[sceneId] ?? NO_ITEMS);
  const update = useStudioStore((s) => s.updateItem);
  const remove = useStudioStore((s) => s.removeItem);
  const selected = useUiStore((s) => (s.selected?.sceneId === sceneId ? s.selected.itemId : null));
  const select = useUiStore((s) => s.select);
  const openPicker = useUiStore((s) => s.openSourcePicker);
  const openDrawer = useUiStore((s) => s.openDrawer);
  const stage = studioMode ? 'edit' : 'single';

  if (items.length === 0) {
    return (
      <div className="flex h-full flex-col gap-2.5 p-3">
        <div className="px-0.5">
          <div className="truncate text-[12.5px] font-medium">
            Nothing in {scene?.name ?? 'this scene'} yet
          </div>
          <div className="text-[11.5px] text-ink-3">Add media, text, or a camera or screen.</div>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-1.5">
          {quick.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => (k.opens ? openDrawer(k.opens) : openPicker(k.id))}
              className="surface-raised flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11.5px] text-ink-2 transition hover:border-line-strong hover:text-ink"
            >
              <k.icon size={14} className="shrink-0 text-ink-3" strokeWidth={1.8} />
              <span className="truncate">{k.name.split(' /')[0]}</span>
              {k.opens && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-ok" />}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={Plus}
          onClick={() => openPicker()}
          className="self-start"
        >
          All sources
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ul className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
        {[...items].reverse().map((it) => {
          const Icon = it.type === 'text' ? Type : it.kind === 'video' ? Video : Image;
          return (
            <li key={it.id}>
              <div
                className={cn(
                  'group flex h-9 items-center gap-2 rounded-[10px] pr-1 pl-2.5 transition',
                  selected === it.id ? 'bg-accent/15 text-ink' : 'hover:bg-white/[0.04]',
                )}
              >
                <button
                  type="button"
                  onClick={() => select({ sceneId, itemId: it.id, stage })}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <Icon size={14} className="shrink-0 text-ink-3" />
                  <span
                    className={cn(
                      'truncate text-[12.5px]',
                      !it.visible && 'text-ink-3 line-through',
                    )}
                  >
                    {labelOf(it)}
                  </span>
                </button>
                <IconButton
                  icon={it.visible ? Eye : EyeOff}
                  label={it.visible ? 'Hide' : 'Show'}
                  size="sm"
                  onClick={() => update(sceneId, it.id, { visible: !it.visible })}
                />
                <IconButton
                  icon={Trash}
                  label="Remove"
                  size="sm"
                  className="opacity-0 group-hover:opacity-100"
                  onClick={() => remove(sceneId, it.id)}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex shrink-0 gap-1 border-t border-line p-2">
        <Button size="sm" variant="ghost" icon={Image} onClick={() => openDrawer('media')}>
          Media
        </Button>
        <Button size="sm" variant="ghost" icon={Type} onClick={() => openDrawer('text')}>
          Text
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={Plus}
          onClick={() => openPicker()}
          className="ml-auto"
        >
          More
        </Button>
      </div>
    </div>
  );
}

export function SourcesActions() {
  const open = useUiStore((s) => s.openSourcePicker);
  return <IconButton icon={Plus} label="Add source" size="sm" onClick={() => open()} />;
}
