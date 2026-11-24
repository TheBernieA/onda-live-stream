import { useEffect } from 'react';
import { DockZone } from '../docks/DockZone';
import { useConfirmStore } from '../state/confirm';
import { removeSceneItem } from '../state/deletions';
import { useUiStore } from '../state/ui';
import { PreviewStage } from './PreviewStage';

/** The studio: the picture, docks under it, docks on the right (never the left). */
export function Workspace() {
  useDeleteSelected();
  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2 pr-2 pb-2">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <PreviewStage />
        <DockZone zone="bottom" />
      </div>
      <DockZone zone="right" />
    </div>
  );
}

/** Delete or Backspace removes the item selected on a picture (not while typing). */
function useDeleteSelected(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const sel = useUiStore.getState().selected;
      if (!sel || useConfirmStore.getState().pending) return;
      e.preventDefault();
      void removeSceneItem(sel.sceneId, sel.itemId);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
