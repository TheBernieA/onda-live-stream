import { describe, expect, it } from 'vitest';
import { cleanFamily, fontFamily, fontName, FONT_PRESETS, localFont } from './fonts';

describe('text fonts', () => {
  it('uses the template’s font when none is chosen', () => {
    expect(fontFamily('')).toBeUndefined();
    expect(fontName('')).toBe('Default font');
  });

  it('gives each preset a stack that ends in a generic family', () => {
    for (const f of FONT_PRESETS) {
      expect(fontFamily(f.id)).toBe(f.stack);
      expect(f.stack).toMatch(/(sans-serif|serif|monospace|cursive)$/);
    }
  });

  it('quotes an installed font by name, and nothing can break out of the quotes', () => {
    expect(fontFamily(localFont('Playfair Display'))).toBe(
      '"Playfair Display", system-ui, sans-serif',
    );
    expect(fontName(localFont('Playfair Display'))).toBe('Playfair Display');
    expect(cleanFamily('Evil"; } body { color: red')).toBe('Evil  body  color: red');
    expect(fontFamily('local:   ')).toBeUndefined();
  });

  it('forgets a preset it no longer knows', () => {
    expect(fontFamily('gone')).toBeUndefined();
  });
});
