/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { PALETTE } from './palette';

// The windows that have been brought onto the palette of docs/art-bible.md (the creature window and bar, the kingdom and building windows, the notices and the start screens)
// may write a color in their source only if it is a color of the palette, or white or black. Add a file to the list once it has been brought onto the palette.
// The sources are read as text through Vite (the project has no Node types, so no fs).
const SOURCES = import.meta.glob('../src/ui/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const FILES = ['UnitWindow', 'UnitBar', 'KingdomsWindow', 'KingdomPanel', 'BuildingWindow', 'Toasts', 'StartScreens'];
const PLAIN = new Set(['#fff', '#ffffff', '#000', '#000000']);

describe('the colors of the windows', () => {
  it('are the colors of the palette', () => {
    for (const f of FILES) {
      const text = SOURCES['../src/ui/' + f + '.tsx'];
      expect(typeof text, f + ' was not found').toBe('string');
      const found = text.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
      for (const c of found) {
        const hex = c.toLowerCase();
        expect(PALETTE.has(hex) || PLAIN.has(hex), f + ' has the color ' + c).toBe(true);
      }
    }
  });
});
