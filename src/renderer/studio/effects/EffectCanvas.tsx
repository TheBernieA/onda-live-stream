import { useEffect, useRef } from 'react';
import { cn } from '../lib/cn';
import type { EffectProcessor } from './processor';

/** A view of a camera with its effect: copies the processor's frame each time one is ready. */
export function EffectCanvas({
  processor,
  mirror,
  className,
}: {
  processor: EffectProcessor;
  mirror: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const view = ref.current;
    const ctx = view?.getContext('2d');
    if (!view || !ctx) return;
    return processor.subscribe(() => {
      const src = processor.canvas;
      if (!src.width) return;
      if (view.width !== src.width || view.height !== src.height) {
        view.width = src.width;
        view.height = src.height;
      }
      ctx.clearRect(0, 0, view.width, view.height);
      ctx.drawImage(src, 0, 0);
    });
  }, [processor]);
  return (
    <canvas
      ref={ref}
      className={cn('size-full object-contain', mirror && '-scale-x-100', className)}
    />
  );
}
