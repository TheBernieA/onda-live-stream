import { Image, Type, Video, Webcam, type LucideIcon } from 'lucide-react';
import { TEMPLATES } from '../text/templates';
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
      return it.title || TEMPLATES[it.template].name;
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
  return it.type === 'text' ? TEMPLATES[it.template].aspect : it.aspect;
}
