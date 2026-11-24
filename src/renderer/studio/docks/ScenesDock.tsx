import { useState } from 'react';
import { Plus, Trash } from 'lucide-react';
import { IconButton } from '../components/Button';
import { cn } from '../lib/cn';
import { MAX_SCENES } from '../scenes/sceneModel';
import { deleteScene } from '../state/deletions';
import { useStudioStore, type Scene } from '../state/studio';
import { SceneBackdrop } from '../backgrounds/SceneBackdrop';

export function ScenesDock() {
  const scenes = useStudioStore((s) => s.scenes);
  const add = useStudioStore((s) => s.addScene);
  const full = scenes.length >= MAX_SCENES;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(116px,1fr))] gap-2 p-2.5">
      {scenes.map((scene, i) => (
        <SceneCard key={scene.id} scene={scene} index={i} />
      ))}
      <button
        type="button"
        onClick={add}
        disabled={full}
        data-tip={full ? `A studio holds up to ${MAX_SCENES} scenes` : undefined}
        className="flex aspect-video flex-col disabled:opacity-40 disabled:hover:bg-transparent items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong text-[11.5px] text-ink-3 transition hover:border-accent/50 hover:bg-accent/[0.05] hover:text-ink"
      >
        <Plus size={16} />
        New scene
      </button>
    </div>
  );
}

function SceneCard({ scene, index }: { scene: Scene; index: number }) {
  const live = useStudioStore((s) => s.activeSceneId === scene.id);
  const inEdit = useStudioStore((s) => s.studioMode && s.previewSceneId === scene.id);
  const canRemove = useStudioStore((s) => s.scenes.length > 1);
  const select = useStudioStore((s) => s.selectScene);
  const rename = useStudioStore((s) => s.renameScene);
  const [renaming, setRenaming] = useState(false);

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => select(scene.id)}
        onDoubleClick={() => setRenaming(true)}
        aria-pressed={inEdit || live}
        aria-label={scene.name}
        title="Click to select · double-click to rename"
        className={cn(
          'relative block aspect-video w-full overflow-hidden rounded-lg bg-raised text-left ring-1 transition duration-150',
          // Tally: red on air, green in Preview (red wins when both).
          live
            ? 'ring-2 ring-live'
            : inEdit
              ? 'ring-2 ring-preview'
              : 'ring-line hover:ring-line-strong',
        )}
      >
        {/* The scene's own background, so scenes are told apart by what they look like. */}
        <SceneBackdrop sceneId={scene.id} still />
        <span className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/75 to-transparent" />
        <span className="absolute top-1.5 left-1.5 grid size-[18px] place-items-center rounded-md bg-black/45 font-mono text-[10px] text-ink-2">
          {index + 1}
        </span>
        <span className="absolute top-1.5 right-1.5 flex gap-1">
          {inEdit && <Tag className="bg-preview">PREVIEW</Tag>}
          {live && <Tag className="bg-live">LIVE</Tag>}
        </span>
        {!renaming && (
          <span className="absolute inset-x-2 bottom-1.5 truncate text-[11.5px] font-semibold text-white/95">
            {scene.name}
          </span>
        )}
      </button>
      {renaming && (
        <input
          autoFocus
          defaultValue={scene.name}
          maxLength={40}
          aria-label="Scene name"
          className="absolute inset-x-1.5 bottom-1 h-6 rounded-md border border-accent/60 bg-black/70 px-1.5 text-[11.5px] font-semibold text-white outline-none"
          onBlur={(e) => {
            rename(scene.id, e.target.value);
            setRenaming(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setRenaming(false);
          }}
        />
      )}
      {canRemove && !renaming && (
        <IconButton
          icon={Trash}
          label="Delete scene"
          size="sm"
          onClick={() => void deleteScene(scene.id)}
          className="absolute top-1.5 left-7 bg-black/55 text-ink-2 opacity-0 group-hover:opacity-100 hover:text-live"
        />
      )}
    </div>
  );
}

function Tag({ className, children }: { className: string; children: string }) {
  return (
    <span
      className={cn(
        'rounded-[5px] px-1.5 py-px text-[9.5px] font-bold tracking-wider text-white',
        className,
      )}
    >
      {children}
    </span>
  );
}
