import type { ComponentType } from 'react';
import {
  AudioLines,
  Clapperboard,
  Layers,
  MessagesSquare,
  PhoneCall,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import type { FeatureId } from '../features';
import type { DockId } from '../layout/dockLayout';
import { MixerActions, MixerDock } from './MixerDock';
import { ScenesDock } from './ScenesDock';
import { SourcesActions, SourcesDock } from '../sources/SourcesDock';
import { ChatDock } from '../chat/ChatDock';
import { GuestsDock } from './GuestsDock';
import { ChannelActions, ChannelDock } from '../mixer/channel/ChannelWindow';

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
  scenes: { title: 'Scenes', icon: Clapperboard, grow: 1, Body: ScenesDock },
  sources: {
    title: 'Sources',
    icon: Layers,
    feature: 'sources',
    grow: 1,
    Body: SourcesDock,
    Actions: SourcesActions,
  },
  chat: { title: 'Chat', icon: MessagesSquare, feature: 'chat', grow: 1, Body: ChatDock },
  guests: { title: 'Guests', icon: PhoneCall, feature: 'guests', grow: 1, Body: GuestsDock },
  mixer: {
    title: 'Audio mixer',
    icon: AudioLines,
    grow: 1.6,
    Body: MixerDock,
    Actions: MixerActions,
  },
  // The channel window, docked (hidden until the window is docked from its header).
  channel: {
    title: 'Channel',
    icon: SlidersHorizontal,
    grow: 1.8,
    Body: ChannelDock,
    Actions: ChannelActions,
  },
};
