import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  ChannelSchema,
  MasterSchema,
  moveChannel,
  newChannel,
  setSlotDevice,
  type Channel,
  type Master,
} from '../audio/mixerModel';
import type { DesktopAudioProblem } from '../audio/mixerModel';
import { persisted } from '../lib/persisted';

export const MixerSchema = z.object({
  channels: z.array(ChannelSchema).max(32),
  master: MasterSchema,
});

interface MixerState {
  channels: Channel[];
  master: Master;
  /** The channel whose processing panel is open. */
  editing: string | null;
  /** Bus A on your headphones (not saved: Onda never opens with a live mic in your ears). */
  listening: boolean;
  setListening: (on: boolean) => void;
  update: (id: string, patch: Partial<Omit<Channel, 'id'>>) => void;
  /** Move a channel to `index` among the others (the mixer's order). */
  moveChannel: (id: string, index: number) => void;
  updateMaster: (patch: Partial<Master>) => void;
  edit: (id: string | null) => void;
  /** Why desktop audio is silent (null: it's sounding, or not tried yet). Not saved. */
  desktopProblem: DesktopAudioProblem | null;
  setDesktopProblem: (p: DesktopAudioProblem | null) => void;
  /** Lock or unlock every strip and the master. */
  lockAll: (locked: boolean) => void;
  /** Give a Mic/Aux slot a device, or disable it (null). */
  setSlot: (slot: number, deviceId: string | null) => void;
}

export const useMixerStore = create<MixerState>()(
  persist(
    (set) => ({
      channels: [
        newChannel('mic', 'Microphone', 'mic'),
        newChannel('desktop', 'Desktop audio', 'desktop'),
        newChannel('media', 'Media', 'media'),
      ],
      master: { volumeDb: 0, muted: false, locked: false, limiter: { on: true, ceilingDb: -1 } },
      editing: null,
      listening: false,
      desktopProblem: null,
      setDesktopProblem: (desktopProblem) => set({ desktopProblem }),
      setListening: (listening) => set({ listening }),
      update: (id, patch) =>
        set((s) => ({ channels: s.channels.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      updateMaster: (patch) => set((s) => ({ master: { ...s.master, ...patch } })),
      moveChannel: (id, index) => set((s) => ({ channels: moveChannel(s.channels, id, index) })),
      edit: (editing) => set({ editing }),
      lockAll: (locked) =>
        set((s) => ({
          channels: s.channels.map((c) => ({ ...c, locked })),
          master: { ...s.master, locked },
          editing: locked ? null : s.editing,
        })),
      setSlot: (slot, deviceId) =>
        set((s) => {
          const channels = setSlotDevice(s.channels, slot, deviceId);
          const editing = channels.some((c) => c.id === s.editing) ? s.editing : null;
          return { channels, editing };
        }),
    }),
    persisted<MixerState, typeof MixerSchema>(
      'mixer',
      MixerSchema,
      (s) => ({ channels: s.channels, master: s.master }),
      // A mixer saved without a Media channel gets one: videos, scene sounds and music had no
      // fader of their own (and the studio's faders didn't reach them).
      (saved) => ({
        ...saved,
        channels: saved.channels.some((c) => c.kind === 'media')
          ? saved.channels
          : [...saved.channels, newChannel('media', 'Media', 'media')],
      }),
    ),
  ),
);

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
