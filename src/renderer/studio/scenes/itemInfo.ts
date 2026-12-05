import {
  AudioWaveform,
  Eye,
  EyeOff,
  Image,
  Music,
  Type,
  Video,
  VideoOff,
  Webcam,
  type LucideIcon,
} from 'lucide-react';
import type { EffectMode } from '../effects/effect';
import { TEMPLATES, textAspect } from '../text/templates';
import { MASTER, VIS_ASPECT, VIS_LABEL } from '../visualizer/visualizer';
import type { SceneItem } from './sceneItems';

/**
 * What every part of the studio needs to know about a scene item, by kind: its name in lists,
 * its icon and the shape of its box. A new kind of item adds its case here.
 */

export function itemLabel(it: SceneItem): string {
  const own = it.label?.trim();
  if (own) return own;
  switch (it.type) {
    case 'media':
    case 'camera':
      return it.name;
    case 'text':
      return it.title.split('\n')[0]?.trim() || TEMPLATES[it.template].name;
    case 'visualizer':
      return 'Audio visualizer';
  }
}

export function itemIcon(it: SceneItem): LucideIcon {
  switch (it.type) {
    case 'media':
      return it.kind === 'video' ? Video : it.kind === 'audio' ? Music : Image;
    case 'camera':
      return Webcam;
    case 'text':
      return Type;
    case 'visualizer':
      return AudioWaveform;
  }
}

const EFFECT_NAME: Record<EffectMode, string> = {
  none: '',
  blur: 'Blur',
  remove: 'Background removed',
  chroma: 'Green screen',
};

/** A short line about the item under its name in lists: its kind and what's set on it. */
export function itemDetail(it: SceneItem): string {
  const own = it.label?.trim();
  switch (it.type) {
    case 'camera':
      return [
        'Camera',
        it.quality === '4k' ? '4K' : it.quality,
        EFFECT_NAME[it.effect.mode],
        it.follow?.on ? 'Follows you' : '',
        it.mirror ? '' : 'Not mirrored',
      ]
        .filter(Boolean)
        .join(' · ');
    case 'media':
      return it.kind !== 'image'
        ? [
            it.kind === 'video' ? 'Video' : 'Audio',
            it.loop ? 'Loops' : 'Plays once',
            it.muted ? 'Muted' : '',
            own ? it.name : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : ['Picture', own ? it.name : ''].filter(Boolean).join(' · ');
    case 'text':
      return ['Text', TEMPLATES[it.template].name].join(' · ');
    case 'visualizer':
      return [
        'Visualizer',
        VIS_LABEL[it.style],
        it.source === MASTER ? 'Master' : 'Mixer input',
      ].join(' · ');
  }
}

/** The name an item would have without the creator's own (for a rename field's placeholder). */
export const defaultLabel = (it: SceneItem): string => itemLabel({ ...it, label: '' });

/** Height / width of the item's box. */
export function itemAspect(it: SceneItem): number {
  if (it.type === 'text') return textAspect(it);
  if (it.type === 'visualizer') return VIS_ASPECT[it.style];
  return it.aspect;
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
