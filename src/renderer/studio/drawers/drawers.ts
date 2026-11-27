import { AudioWaveform, Images, Type, Wallpaper, Webcam, type LucideIcon } from 'lucide-react';

/** The panels that open beside the rail. A new one = an id here, its entry, and its component. */
export const DRAWER_IDS = ['cameras', 'media', 'text', 'visualizer', 'background'] as const;
export type Drawer = (typeof DRAWER_IDS)[number];

/** `rail`: has a button on the rail (the rest open from Sources › Add source and Edit, or the preview's Background button). */
export const DRAWERS: Record<Drawer, { label: string; icon: LucideIcon; rail: boolean }> = {
  cameras: { label: 'Cameras', icon: Webcam, rail: true },
  media: { label: 'Media', icon: Images, rail: true },
  text: { label: 'Text', icon: Type, rail: true },
  visualizer: { label: 'Audio visualizer', icon: AudioWaveform, rail: false },
  background: { label: 'Background', icon: Wallpaper, rail: false },
};
