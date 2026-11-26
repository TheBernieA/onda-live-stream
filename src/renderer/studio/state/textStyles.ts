import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persisted } from '../lib/persisted';
import { TEXT_MOTIONS } from '../text/motion';
import { TEXT_LOOKS, TEXT_WEIGHTS } from '../text/templates';

export const MAX_TEXT_STYLES = 40;

/** A saved look for text: font, colours, weight, look and motion (not the words or the place). */
export const TextStyleSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(40),
  font: z.string().max(120),
  accent: z.string().max(20),
  color: z.string().max(20),
  weight: z.enum(TEXT_WEIGHTS),
  look: z.enum(TEXT_LOOKS),
  motion: z.enum(TEXT_MOTIONS),
});
export type TextStyle = z.infer<typeof TextStyleSchema>;
export type TextStyleFields = Omit<TextStyle, 'id' | 'name'>;

const StylesSchema = z.object({ styles: z.array(TextStyleSchema).max(MAX_TEXT_STYLES) });

interface TextStylesState {
  /** The creator's saved text styles (Text panel), on this computer. */
  styles: TextStyle[];
  save: (name: string, fields: TextStyleFields) => void;
  remove: (id: string) => void;
}

export const useTextStylesStore = create<TextStylesState>()(
  persist(
    (set) => ({
      styles: [],
      save: (name, fields) =>
        set((s) => {
          const clean = name.trim().slice(0, 40) || 'My style';
          // Saving under a name that's taken updates that style.
          const same = s.styles.find((x) => x.name.toLowerCase() === clean.toLowerCase());
          const style: TextStyle = { ...fields, id: same?.id ?? crypto.randomUUID(), name: clean };
          const rest = s.styles.filter((x) => x.id !== style.id);
          return { styles: [style, ...rest].slice(0, MAX_TEXT_STYLES) };
        }),
      remove: (id) => set((s) => ({ styles: s.styles.filter((x) => x.id !== id) })),
    }),
    persisted<TextStylesState, typeof StylesSchema>('textStyles', StylesSchema, (s) => ({
      styles: s.styles,
    })),
  ),
);

/** The parts of a text item a style carries. */
export function styleOf(f: TextStyleFields): TextStyleFields {
  return {
    font: f.font,
    accent: f.accent,
    color: f.color,
    weight: f.weight,
    look: f.look,
    motion: f.motion,
  };
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
