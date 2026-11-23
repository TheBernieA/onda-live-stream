import { useState } from 'react';
import { Plus, Trash } from 'lucide-react';
import { IconButton } from '../components/Button';
import { TextInput } from '../components/Field';
import { cn } from '../lib/cn';
import { useStudioStore, type Scene } from '../state/studio';

/** Hues for scene thumbnails until the compositor draws real ones. */
const TINTS = ['#7c6cff', '#22d3ee', '#f472b6', '#fb923c', '#34d399', '#facc15'];

export function ScenesDock() {
  const scenes = useStudioStore((s) => s.scenes);
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2 p-2.5">
      {scenes.map((scene, i) => (
        <SceneCard key={scene.id} scene={scene} index={i} />
      ))}
    </div>
  );
}

function SceneCard({ scene, index }: { scene: Scene; index: number }) {
  const live = useStudioStore((s) => s.activeSceneId === scene.id);
  const inEdit = useStudioStore((s) => s.studioMode && s.previewSceneId === scene.id);
  const canRemove = useStudioStore((s) => s.scenes.length > 1);
  const select = useStudioStore((s) => s.selectScene);
  const rename = useStudioStore((s) => s.renameScene);
  const remove = useStudioStore((s) => s.removeScene);
  const [editing, setEditing] = useState(false);
  const tint = TINTS[index % TINTS.length] ?? TINTS[0];

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => select(scene.id)}
        onDoubleClick={() => setEditing(true)}
        aria-pressed={inEdit || live}
        className={cn(
          'relative block aspect-video w-full overflow-hidden rounded-xl border transition',
          inEdit
            ? 'border-transparent ring-2 ring-accent'
            : live
              ? 'border-transparent ring-2 ring-live/80'
              : 'border-line hover:border-line-strong',
        )}
        style={{
          background: `radial-gradient(120% 90% at 0% 0%, ${tint}55, transparent 60%), radial-gradient(90% 90% at 100% 100%, ${tint}22, transparent 60%), #101017`,
        }}
      >
        <span className="absolute top-1.5 left-1.5 rounded-md bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-ink-2 backdrop-blur">
          {index + 1}
        </span>
        <span className="absolute top-1.5 right-1.5 flex gap-1">
          {inEdit && (
            <span className="rounded-md bg-accent px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-white">
              EDIT
            </span>
          )}
          {live && (
            <span className="rounded-md bg-live px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-white">
              LIVE
            </span>
          )}
        </span>
      </button>
      {editing ? (
        <TextInput
          autoFocus
          defaultValue={scene.name}
          maxLength={40}
          aria-label="Scene name"
          className="mt-1.5 h-6 w-full px-1.5 text-xs"
          onBlur={(e) => {
            rename(scene.id, e.target.value);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setEditing(false);
          }}
        />
      ) : (
        <div
          className="mt-1.5 truncate px-0.5 text-xs font-medium text-ink-2"
          onDoubleClick={() => setEditing(true)}
          title="Double-click to rename"
        >
          {scene.name}
        </div>
      )}
      {canRemove && (
        <IconButton
          icon={Trash}
          label="Delete scene"
          size="sm"
          tipSide="top"
          onClick={() => remove(scene.id)}
          className="absolute right-1.5 bottom-8 bg-black/60 opacity-0 backdrop-blur group-hover:opacity-100"
        />
      )}
    </div>
  );
}

export function ScenesActions() {
  const add = useStudioStore((s) => s.addScene);
  return <IconButton icon={Plus} label="New scene" size="sm" onClick={add} />;
}
