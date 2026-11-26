import northernLights from '../assets/backgrounds/northern-lights.jpg';
import alpineLake from '../assets/backgrounds/alpine-lake.jpg';
import autumnForest from '../assets/backgrounds/autumn-forest.jpg';
import dunes from '../assets/backgrounds/dunes.jpg';
import goldenMist from '../assets/backgrounds/golden-mist.jpg';
import alpenglow from '../assets/backgrounds/alpenglow.jpg';
import mountainDusk from '../assets/backgrounds/mountain-dusk.jpg';
import goldenHour from '../assets/backgrounds/golden-hour.jpg';
import roomBookshelf from '../assets/backgrounds/room-bookshelf.jpg';
import roomSofa from '../assets/backgrounds/room-sofa.jpg';
import roomDesk from '../assets/backgrounds/room-desk.jpg';
import roomGallery from '../assets/backgrounds/room-gallery.jpg';
import roomArt from '../assets/backgrounds/room-art.jpg';
import roomKitchen from '../assets/backgrounds/room-kitchen.jpg';
import roomOffice from '../assets/backgrounds/room-office.jpg';
import roomBrick from '../assets/backgrounds/room-brick.jpg';
import roomCafe from '../assets/backgrounds/room-cafe.jpg';
import roomMural from '../assets/backgrounds/room-mural.jpg';
import aurora from '../assets/backgrounds/aurora.svg';
import neonGrid from '../assets/backgrounds/neon-grid.svg';
import ocean from '../assets/backgrounds/ocean.svg';
import paper from '../assets/backgrounds/paper.svg';
import studio from '../assets/backgrounds/studio.svg';
import sunset from '../assets/backgrounds/sunset.svg';

/**
 * Backgrounds that come with Onda (1920×1080, in assets/backgrounds): SVGs drawn for Onda, and
 * photos (rooms to put behind you with a green screen, and scenery) in the public domain or under CC0 (each one's source in assets/backgrounds/README.md). A
 * new one = a file there, its source in the README, and an entry here.
 */
export const BACKGROUND_PRESETS = [
  { id: 'room-bookshelf', name: 'Bookshelf', url: roomBookshelf, group: 'rooms' },
  { id: 'room-sofa', name: 'Sofa wall', url: roomSofa, group: 'rooms' },
  { id: 'room-desk', name: 'Creator desk', url: roomDesk, group: 'rooms' },
  { id: 'room-gallery', name: 'Wood wall', url: roomGallery, group: 'rooms' },
  { id: 'room-art', name: 'Art wall', url: roomArt, group: 'rooms' },
  { id: 'room-kitchen', name: 'Kitchen', url: roomKitchen, group: 'rooms' },
  { id: 'room-office', name: 'Minimal office', url: roomOffice, group: 'rooms' },
  { id: 'room-brick', name: 'Brick wall', url: roomBrick, group: 'rooms' },
  { id: 'room-cafe', name: 'Café shelves', url: roomCafe, group: 'rooms' },
  { id: 'room-mural', name: 'Mural', url: roomMural, group: 'rooms' },
  { id: 'aurora', name: 'Aurora', url: aurora, group: 'graphics' },
  { id: 'studio', name: 'Studio', url: studio, group: 'graphics' },
  { id: 'sunset', name: 'Sunset', url: sunset, group: 'graphics' },
  { id: 'neon-grid', name: 'Neon grid', url: neonGrid, group: 'graphics' },
  { id: 'ocean', name: 'Ocean', url: ocean, group: 'graphics' },
  { id: 'paper', name: 'Paper', url: paper, group: 'graphics' },
  { id: 'northern-lights', name: 'Northern lights', url: northernLights, group: 'scenery' },
  { id: 'alpine-lake', name: 'Alpine lake', url: alpineLake, group: 'scenery' },
  { id: 'autumn-forest', name: 'Autumn forest', url: autumnForest, group: 'scenery' },
  { id: 'dunes', name: 'Dunes', url: dunes, group: 'scenery' },
  { id: 'golden-mist', name: 'Golden mist', url: goldenMist, group: 'scenery' },
  { id: 'alpenglow', name: 'Alpenglow', url: alpenglow, group: 'scenery' },
  { id: 'mountain-dusk', name: 'Mountain dusk', url: mountainDusk, group: 'scenery' },
  { id: 'golden-hour', name: 'Golden hour', url: goldenHour, group: 'scenery' },
] as const;

/**
 * How the picker groups them. Rooms are what a webcam sees behind someone at a desk (a wall or
 * shelves a metre or two away, at seated eye level, softened a little as a camera focused on a
 * face would), so with a green screen or background removal you look like you're there.
 */
export const PRESET_GROUPS = [
  { id: 'rooms', name: 'Rooms' },
  { id: 'scenery', name: 'Scenery' },
  { id: 'graphics', name: 'Graphics' },
] as const;

export type PresetId = (typeof BACKGROUND_PRESETS)[number]['id'];
export const PRESET_IDS = BACKGROUND_PRESETS.map((p) => p.id) as [PresetId, ...PresetId[]];
