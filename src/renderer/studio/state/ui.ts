import { create } from 'zustand';
import type { PlatformId } from '../platforms/platforms';

export type View = 'studio' | 'settings';
export type SettingsSection =
  | 'guide'
  | 'features'
  | 'destinations'
  | 'output'
  | 'audio'
  | 'cameras'
  | 'plugins'
  | 'branding'
  | 'appearance'
  | 'shortcuts'
  | 'about';

/** The panels that open beside the rail. */
import type { Drawer } from '../drawers/drawers';

export type { Drawer };

/** The item picked on a stage (its frame and toolbar show). */
export interface Selection {
  sceneId: string;
  itemId: string;
  /** Which picture it was picked in (Edit and Live can show the same scene). */
  stage: StageKey;
}

export type StageKey = 'single' | 'edit' | 'live';

/** The stage where the scene being worked on is edited: Preview in studio mode, else the one picture. */
export const editStage = (studioMode: boolean): StageKey => (studioMode ? 'edit' : 'single');

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: 'info' | 'soon' | 'error';
  /** A button that does what the notice suggests (the notice then stays a little longer). */
  action?: { label: string; run: () => void };
}

/** The destination popup: a new one (its platform chosen, or still to choose) or one to edit. */
export type DestinationDialog = { platform?: PlatformId } | { id: string };

interface UiState {
  view: View;
  destinationDialog: DestinationDialog | null;
  drawer: Drawer | null;
  toggleDrawer: (d: Drawer) => void;
  openDrawer: (d: Drawer) => void;
  closeDrawer: () => void;
  selected: Selection | null;
  select: (s: Selection | null) => void;
  /** Sources › Add source, open on a kind of source or none. */
  sourcePicker: { kind?: string } | null;
  openSourcePicker: (kind?: string) => void;
  closeSourcePicker: () => void;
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
const TOAST_ACTION_MS = 12_000;
let nextToast = 1;

/**
 * Leaving the Text (or Visualizer) panel lets go of the selection, so it opens on its gallery next time rather
 * than on the text being edited when it closed (the toolbar's Edit text selects first, then
 * opens it).
 */
function leaveText(
  s: { drawer: Drawer | null; selected: Selection | null },
  next: Drawer | null,
): { selected?: null } {
  const editor = s.drawer === 'text' || s.drawer === 'visualizer';
  return editor && next !== s.drawer && s.selected ? { selected: null } : {};
}

export const useUiStore = create<UiState>()((set, get) => ({
  view: 'studio',
  section: 'guide',
  destinationDialog: null,
  drawer: null,
  toggleDrawer: (d) =>
    set((s) => ({
      drawer: s.drawer === d ? null : d,
      view: 'studio',
      ...leaveText(s, s.drawer === d ? null : d),
    })),
  openDrawer: (drawer) => set((s) => ({ drawer, view: 'studio', ...leaveText(s, drawer) })),
  closeDrawer: () => set((s) => ({ drawer: null, ...leaveText(s, null) })),
  selected: null,
  select: (selected) => set({ selected }),
  sourcePicker: null,
  openSourcePicker: (kind) => set({ sourcePicker: kind ? { kind } : {} }),
  closeSourcePicker: () => set({ sourcePicker: null }),
  openDestinationDialog: (destinationDialog) => set({ destinationDialog }),
  closeDestinationDialog: () => set({ destinationDialog: null }),
  toasts: [],
  openStudio: () => set({ view: 'studio' }),
  openSettings: (section) => set((s) => ({ view: 'settings', section: section ?? s.section })),
  notify: (t) => {
    const id = nextToast++;
    // Newest last; at most three on screen.
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    setTimeout(() => get().dismiss(id), t.action ? TOAST_ACTION_MS : TOAST_MS);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
