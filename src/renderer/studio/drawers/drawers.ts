import { Images, Type, Webcam, type LucideIcon } from 'lucide-react';

/** The panels that open beside the rail. A new one = an id here, its entry, and its component. */
export const DRAWER_IDS = ['cameras', 'media', 'text'] as const;
export type Drawer = (typeof DRAWER_IDS)[number];

export const DRAWERS: Record<Drawer, { label: string; icon: LucideIcon }> = {
  cameras: { label: 'Cameras', icon: Webcam },
  media: { label: 'Media', icon: Images },
  text: { label: 'Text', icon: Type },
};
