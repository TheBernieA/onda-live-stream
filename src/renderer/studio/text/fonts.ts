/**
 * Fonts for text graphics. A font is stored as a word: '' (the template's own), one of the
 * presets below (stacks that find a good match on macOS and Windows alike), or `local:<family>`
 * for a font installed on this computer (the creator's own; the stream window draws it by name,
 * on the same computer).
 */
export interface FontPreset {
  id: string;
  name: string;
  stack: string;
}

export const FONT_PRESETS: readonly FontPreset[] = [
  { id: 'system', name: 'System', stack: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  {
    id: 'grotesk',
    name: 'Grotesk',
    stack: '"Helvetica Neue", Helvetica, Arial, "Segoe UI", sans-serif',
  },
  {
    id: 'geometric',
    name: 'Geometric',
    stack: 'Futura, "Avenir Next", Avenir, "Century Gothic", "Segoe UI", sans-serif',
  },
  {
    id: 'rounded',
    name: 'Rounded',
    stack: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Segoe UI", sans-serif',
  },
  {
    id: 'condensed',
    name: 'Condensed',
    stack:
      '"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", "Bahnschrift Condensed", sans-serif',
  },
  { id: 'impact', name: 'Poster', stack: 'Impact, Haettenschweiler, "Arial Black", sans-serif' },
  {
    id: 'serif',
    name: 'Serif',
    stack: 'ui-serif, "New York", Georgia, Cambria, "Times New Roman", serif',
  },
  {
    id: 'didone',
    name: 'Elegant',
    stack: 'Didot, "Bodoni 72", "Bodoni MT", "Playfair Display", Georgia, serif',
  },
  {
    id: 'mono',
    name: 'Mono',
    stack: 'ui-monospace, "SF Mono", Menlo, Consolas, "Cascadia Mono", monospace',
  },
  {
    id: 'hand',
    name: 'Handwritten',
    stack: '"Bradley Hand", "Segoe Print", "Marker Felt", "Comic Sans MS", cursive',
  },
];

const LOCAL = 'local:';

/** A family name as it may go in CSS (quotes and backslashes can't break out of the string). */
export function cleanFamily(name: string): string {
  return name
    .replace(/["\\;{}<>]/g, '')
    .trim()
    .slice(0, 100);
}

export const localFont = (family: string): string => `${LOCAL}${cleanFamily(family)}`;

/** The CSS font-family for a stored font (undefined: the template's own). */
export function fontFamily(font: string): string | undefined {
  if (!font) return undefined;
  if (font.startsWith(LOCAL)) {
    const family = cleanFamily(font.slice(LOCAL.length));
    return family ? `"${family}", system-ui, sans-serif` : undefined;
  }
  return FONT_PRESETS.find((f) => f.id === font)?.stack;
}

/** What to call a stored font in the studio. */
export function fontName(font: string): string {
  if (!font) return 'Default font';
  if (font.startsWith(LOCAL)) return cleanFamily(font.slice(LOCAL.length)) || 'Default font';
  return FONT_PRESETS.find((f) => f.id === font)?.name ?? 'Default font';
}

interface LocalFontData {
  family: string;
}
type QueryLocalFonts = () => Promise<LocalFontData[]>;

/** Can this window list the computer's fonts? */
export const canListFonts = (): boolean =>
  typeof (window as unknown as { queryLocalFonts?: unknown }).queryLocalFonts === 'function';

/**
 * The font families installed on this computer, sorted, each once. Asks once (Onda's page is
 * allowed: security/permissions.ts); null when it can't (refused, or not supported).
 */
export async function installedFamilies(): Promise<string[] | null> {
  const query = (window as unknown as { queryLocalFonts?: QueryLocalFonts }).queryLocalFonts;
  if (!query) return null;
  try {
    const fonts = await query();
    const families = new Set<string>();
    for (const f of fonts) {
      const name = cleanFamily(f.family);
      // Fonts whose names start with a dot are the system's private ones.
      if (name && !name.startsWith('.')) families.add(name);
    }
    return [...families].sort((a, b) => a.localeCompare(b));
  } catch {
    return null;
  }
}
