import { useEffect, useRef } from 'react';
import { cn } from '../lib/cn';

/**
 * A live MediaStream (a camera) in a <video>: silent, playing, optionally mirrored. Reports the
 * picture's shape (height / width) when it's known or changes (a phone turned sideways).
 */
export function StreamVideo({
  stream,
  mirror = false,
  fit = 'contain',
  onAspect,
  className,
}: {
  stream: MediaStream;
  mirror?: boolean;
  fit?: 'contain' | 'cover';
  onAspect?: (aspect: number) => void;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (v && v.srcObject !== stream) v.srcObject = stream;
  }, [stream]);
  const report = (): void => {
    const v = ref.current;
    if (v && v.videoWidth > 0) onAspect?.(v.videoHeight / v.videoWidth);
  };
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      onLoadedMetadata={report}
      onResize={report}
      className={cn(
        'size-full',
        fit === 'cover' ? 'object-cover' : 'object-contain',
        mirror && '-scale-x-100',
        className,
      )}
    />
  );
}
