/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';
import { PALETTE } from './palette';

// The windows that have been brought onto the palette of docs/art-bible.md may write a color in their source only if it is a color of the palette, or white or black.
// Every window, the menus, the dock and the top bar are on the list. Not yet on it: Game.tsx (the label tip and the kingdom labels), the gallery and the sharpness lab (developer pages, which show colors on purpose),
// and the icon art itself (see section 2 of the art bible for its extra families). Add a file to the list once it has been brought onto the palette.
// The sources are read as text through Vite (the project has no Node types, so no fs).
const SOURCES = import.meta.glob('../src/ui/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const FILES = [
  'UnitWindow',
  'UnitBar',
  'TraitsTab',
  'KingdomsWindow',
  'KingdomPanel',
  'BuildingWindow',
  'WarsPanel',
  'GameMenu',
  'MenuPanels',
  'Toasts',
  'StartScreens',
  'Dock',
  'Hud',
  'wbWindow',
];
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
