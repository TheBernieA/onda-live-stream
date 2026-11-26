import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { NodeId } from '../mixer/channel/eqGeometry';
import { persisted } from '../lib/persisted';
import { useLayoutStore } from './layout';
import { useMixerStore } from './mixer';

/**
 * The channel window: a channel's processing (EQ, dynamics, input, presets, desk) on a screen of
 * its own. It floats over the studio (moved and resized freely) or docks as the Channel dock;
 * where it was, its size and the tab last used are saved on this computer.
 */
export const CHANNEL_TABS = ['eq', 'dynamics', 'input', 'presets', 'desk'] as const;
export type ChannelTab = (typeof CHANNEL_TABS)[number];

export interface WindowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const MIN_W = 640;
export const MIN_H = 420;

const Schema = z.object({
  tab: z.enum(CHANNEL_TABS),
  docked: z.boolean(),
  rect: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }),
});

interface ChannelWindowState extends z.infer<typeof Schema> {
  /** The EQ node being edited (not saved). */
  node: NodeId;
}

export const useChannelWindow = create<ChannelWindowState>()(
  persist(
    () => ({
      tab: 'eq',
      docked: false,
      rect: { x: 140, y: 90, w: 940, h: 580 },
      node: 2,
    }),
    persisted<ChannelWindowState, typeof Schema>('channelWindow', Schema, (s) => ({
      tab: s.tab,
      docked: s.docked,
      rect: s.rect,
    })),
  ),
);

/** Open a channel's window (docked: show the Channel dock). */
export function openChannel(id: string): void {
  useMixerStore.getState().edit(id);
  if (useChannelWindow.getState().docked) useLayoutStore.getState().show('channel');
}

export const closeChannel = (): void => useMixerStore.getState().edit(null);
export function setChannelTab(tab: ChannelTab): void {
  useChannelWindow.setState({ tab });
}
export function selectNode(node: NodeId): void {
  useChannelWindow.setState({ node });
}

/** Dock the window as the Channel dock, or float it over the studio again. */
export function setDocked(docked: boolean): void {
  useChannelWindow.setState({ docked });
  const layout = useLayoutStore.getState();
  if (docked) layout.show('channel');
  else layout.hide('channel');
}

/** Keep a floating window on screen (some of its header always reachable). */
export function fitRect(r: WindowRect, vw: number, vh: number): WindowRect {
  const w = Math.max(MIN_W, Math.min(r.w, vw - 16));
  const h = Math.max(MIN_H, Math.min(r.h, vh - 16));
  return {
    w,
    h,
    x: Math.round(Math.min(Math.max(r.x, 8 - w + 160), vw - 160)),
    y: Math.round(Math.min(Math.max(r.y, 8), vh - 48)),
  };
}

export function setRect(rect: WindowRect): void {
  useChannelWindow.setState({ rect });
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
