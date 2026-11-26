import { CameraOff, RotateCcw } from 'lucide-react';
import { describeCameraProblem, type CameraProblem } from '../lib/cameraPool';

/**
 * Why a camera isn't showing, and a way to ask again, sized against its own box: it reads in
 * the Cameras panel's preview and in a corner camera on the picture alike.
 */
export function CameraProblemView({
  problem,
  name,
  onRetry,
}: {
  problem: CameraProblem;
  /** The camera's name, when the box could be one of several. */
  name?: string;
  onRetry: () => void;
}) {
  const { title, body } = describeCameraProblem(problem);
  return (
    <div className="size-full [container-type:size]">
      <div className="flex size-full flex-col items-center justify-center gap-[2.5cqh] bg-black/70 p-[4cqw] text-center">
        <CameraOff className="size-[clamp(10px,11cqh,24px)] text-ink-3" />
        <span className="text-[clamp(8px,8cqh,14px)] font-medium text-ink-2">{title}</span>
        <span className="hidden max-w-full text-[clamp(8px,6cqh,12px)] leading-snug text-ink-3 @[260px]:block">
          {name ?? body}
        </span>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onRetry}
          className="flex items-center gap-1 rounded-full border border-white/20 px-[1.2em] py-[0.35em] text-[clamp(8px,6.5cqh,12px)] text-ink-2 transition hover:border-white/40 hover:text-ink"
        >
          <RotateCcw className="size-[1em]" /> Try again
        </button>
      </div>
    </div>
  );
}
