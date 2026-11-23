import type { ComponentType } from 'react';
import {
  AudioLines,
  Clapperboard,
  Gauge,
  Image,
  Layers,
  MessagesSquare,
  PhoneCall,
  Radio,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { FeatureId } from '../features';
import type { DockId } from '../layout/dockLayout';
import { BrandActions, BrandDock } from './BrandDock';
import { DestinationsActions, DestinationsDock } from './DestinationsDock';
import { MixerActions, MixerDock } from './MixerDock';
import { ScenesActions, ScenesDock } from './ScenesDock';
import { CameraFxDock, ChatDock, GuestsDock, SourcesDock } from './SoonDocks';
import { StatsDock } from './StatsDock';

/** The drag payload type for a dock being moved. */
export const DOCK_MIME = 'application/x-onda-dock';

export interface DockDef {
  title: string;
  icon: LucideIcon;
  /** Its feature's status badge shows in the header until the feature is available. */
  feature?: FeatureId;
  /** Share of the width when docks sit side by side (bottom zone). */
  grow: number;
  Body: ComponentType;
  /** Header buttons (add scene, add destination…). */
  Actions?: ComponentType;
}

export const DOCKS: Record<DockId, DockDef> = {
  scenes: {
    title: 'Scenes',
    icon: Clapperboard,
    grow: 1,
    Body: ScenesDock,
    Actions: ScenesActions,
  },
  sources: { title: 'Sources', icon: Layers, feature: 'sources', grow: 1, Body: SourcesDock },
  brand: { title: 'Logo', icon: Image, grow: 1, Body: BrandDock, Actions: BrandActions },
  camerafx: {
    title: 'Background',
    icon: Sparkles,
    feature: 'background',
    grow: 1,
    Body: CameraFxDock,
  },
  chat: { title: 'Chat', icon: MessagesSquare, feature: 'chat', grow: 1, Body: ChatDock },
  guests: { title: 'Guests', icon: PhoneCall, feature: 'guests', grow: 1, Body: GuestsDock },
  destinations: {
    title: 'Destinations',
    icon: Radio,
    grow: 1,
    Body: DestinationsDock,
    Actions: DestinationsActions,
  },
  mixer: {
    title: 'Audio mixer',
    icon: AudioLines,
    grow: 3,
    Body: MixerDock,
    Actions: MixerActions,
  },
  stats: { title: 'Stream health', icon: Gauge, feature: 'health', grow: 1, Body: StatsDock },
};
