import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { PALETTE } from './palette';

// The windows that have been brought onto the palette of docs/art-bible.md (the creature window and bar, the kingdom and building windows, the notices and the start screens)
// may write a color in their source only if it is a color of the palette, or white or black. Add a file to the list once it has been brought onto the palette.
const FILES = [
  'src/ui/UnitWindow.tsx',
  'src/ui/UnitBar.tsx',
  'src/ui/KingdomsWindow.tsx',
  'src/ui/KingdomPanel.tsx',
  'src/ui/BuildingWindow.tsx',
  'src/ui/Toasts.tsx',
  'src/ui/StartScreens.tsx',
];
const PLAIN = new Set(['#fff', '#ffffff', '#000', '#000000']);

describe('the colors of the windows', () => {
  it('are the colors of the palette', () => {
    for (const f of FILES) {
      const text = readFileSync(f, 'utf8');
      const found = text.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
      for (const c of found) {
        const hex = c.toLowerCase();
        expect(PALETTE.has(hex) || PLAIN.has(hex), f + ' has the color ' + c).toBe(true);
      }
    }
  });
});
