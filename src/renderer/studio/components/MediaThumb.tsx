import { FileAudio } from 'lucide-react';
import { mediaUrl, type MediaItem } from '../contract';

/** A media file at a glance, filling its box: the picture, a video's frame at 1 s, or a note. */
export function MediaThumb({ m }: { m: MediaItem }) {
  const src = mediaUrl(m.id);
  if (m.kind === 'image')
    return <img src={src} alt="" className="size-full object-cover" draggable={false} />;
  if (m.kind === 'video')
    return <video src={`${src}#t=1`} preload="metadata" muted className="size-full object-cover" />;
  return (
    <div className="grid size-full place-items-center bg-linear-to-br from-accent/25 to-transparent">
      <FileAudio size={22} className="text-ink-2" />
    </div>
  );
}
