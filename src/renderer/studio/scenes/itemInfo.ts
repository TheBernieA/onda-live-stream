import { Eye, EyeOff, Image, Type, Video, VideoOff, Webcam, type LucideIcon } from 'lucide-react';
import { TEMPLATES, textAspect } from '../text/templates';
import type { SceneItem } from './sceneItems';

/**
 * What every part of the studio needs to know about a scene item, by kind: its name in lists,
 * its icon and the shape of its box. A new kind of item adds its case here.
 */

export function itemLabel(it: SceneItem): string {
  switch (it.type) {
    case 'media':
    case 'camera':
      return it.name;
    case 'text':
      return it.title.split('\n')[0]?.trim() || TEMPLATES[it.template].name;
  }
}

export function itemIcon(it: SceneItem): LucideIcon {
  switch (it.type) {
    case 'media':
      return it.kind === 'video' ? Video : Image;
    case 'camera':
      return Webcam;
    case 'text':
      return Type;
  }
}

/** Height / width of the item's box. */
export function itemAspect(it: SceneItem): number {
  return it.type === 'text' ? textAspect(it) : it.aspect;
}

/**
 * Showing and hiding, in the item's words: a hidden camera is a camera switched off (it's
 * released, its light goes out, the scene's background stays).
 */
export function visibilityAction(it: SceneItem): { label: string; icon: LucideIcon } {
  if (it.type === 'camera') {
    return it.visible
      ? { label: 'Turn camera off', icon: VideoOff }
      : { label: 'Turn camera on', icon: Video };
  }
  return it.visible ? { label: 'Hide', icon: EyeOff } : { label: 'Show', icon: Eye };
}
