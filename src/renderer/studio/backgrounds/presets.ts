import aurora from '../assets/backgrounds/aurora.svg';
import neonGrid from '../assets/backgrounds/neon-grid.svg';
import ocean from '../assets/backgrounds/ocean.svg';
import paper from '../assets/backgrounds/paper.svg';
import studio from '../assets/backgrounds/studio.svg';
import sunset from '../assets/backgrounds/sunset.svg';

/**
 * Backgrounds that come with Onda (1920×1080 SVGs in assets/backgrounds, drawn for Onda). A new
 * one = a file there and an entry here.
 */
export const BACKGROUND_PRESETS = [
  { id: 'aurora', name: 'Aurora', url: aurora },
  { id: 'studio', name: 'Studio', url: studio },
  { id: 'sunset', name: 'Sunset', url: sunset },
  { id: 'neon-grid', name: 'Neon grid', url: neonGrid },
  { id: 'ocean', name: 'Ocean', url: ocean },
  { id: 'paper', name: 'Paper', url: paper },
] as const;

export type PresetId = (typeof BACKGROUND_PRESETS)[number]['id'];
export const PRESET_IDS = BACKGROUND_PRESETS.map((p) => p.id) as [PresetId, ...PresetId[]];
