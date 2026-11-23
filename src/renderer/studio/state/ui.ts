import { create } from 'zustand';
import type { PlatformId } from '../platforms/platforms';

export type View = 'studio' | 'settings';
export const SETTINGS_SECTIONS = [
  'guide',
  'features',
  'destinations',
  'output',
  'audio',
  'cameras',
  'plugins',
  'appearance',
  'shortcuts',
  'about',
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: 'info' | 'soon' | 'error';
}

/** The destination popup: a new one (its platform chosen, or still to choose) or one to edit. */
export type DestinationDialog = { platform?: PlatformId } | { id: string };

interface UiState {
  view: View;
  destinationDialog: DestinationDialog | null;
  openDestinationDialog: (d: DestinationDialog) => void;
  closeDestinationDialog: () => void;
  section: SettingsSection;
  toasts: Toast[];
  openStudio: () => void;
  openSettings: (section?: SettingsSection) => void;
  notify: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
}

const TOAST_MS = 4200;
let nextToast = 1;

export const useUiStore = create<UiState>()((set, get) => ({
  view: 'studio',
  section: 'guide',
  destinationDialog: null,
  openDestinationDialog: (destinationDialog) => set({ destinationDialog }),
  closeDestinationDialog: () => set({ destinationDialog: null }),
  toasts: [],
  openStudio: () => set({ view: 'studio' }),
  openSettings: (section) => set((s) => ({ view: 'settings', section: section ?? s.section })),
  notify: (t) => {
    const id = nextToast++;
    // Newest last; at most three on screen.
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    setTimeout(() => get().dismiss(id), TOAST_MS);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));
