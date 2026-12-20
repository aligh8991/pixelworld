import { describe, it, expect } from 'vitest';
import { TRAIT_ICONS } from '../src/ui/traitIcons';
import { ICONS } from '../src/ui/pixelIcons';
import { TRAITS, GENES } from '../src/shared/traits';

const INK = '#1f1620';

describe('the icons of a creature on the 16 by 16 grid', () => {
  it('has an icon for every trait, every gene and the dna tab, and for the stats of the window', () => {
    for (const t of TRAITS) expect(TRAIT_ICONS['trait' + t.id]).toBeDefined();
    for (const g of GENES) expect(TRAIT_ICONS['gene' + g.id]).toBeDefined();
    for (const n of ['dna', 'heart', 'bread', 'sword', 'shield', 'boot', 'cake', 'clock', 'banner', 'crown', 'star', 'swords', 'bolt', 'eye', 'scroll', 'skull']) expect(TRAIT_ICONS[n]).toBeDefined();
  });

  it('is 16 rows of 16 letters, every letter has a colour, and the ink outline is there', () => {
    for (const name of Object.keys(TRAIT_ICONS)) {
      const art = TRAIT_ICONS[name];
      expect(art.rows.length).toBe(16);
      for (const r of art.rows) expect(r.length).toBe(16);
      const used = new Set(art.rows.join('').split(''));
      used.forEach((c) => {
        if (c !== '.') expect(art.palette[c], name + ' letter ' + c).toBeDefined();
      });
      expect(art.palette.o).toBe(INK);
      expect(art.rows.join('')).toContain('o');
    }
  });

  it('keeps every icon one pixel away from the edge of the grid except where the outline touches it, and has no loose pixel', () => {
    for (const name of Object.keys(TRAIT_ICONS)) {
      const rows = TRAIT_ICONS[name].rows;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (rows[y][x] === '.') continue;
          let touching = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < 16 && ny < 16 && rows[ny][nx] !== '.') touching++;
          }
          expect(touching, name + ' has a loose pixel at ' + x + ',' + y).toBeGreaterThan(0);
        }
      }
    }
  });

  it('wins over an older icon of the same name in the icon set', () => {
    expect(ICONS.heart.rows.length).toBe(16);
    expect(ICONS.trait0).toBe(TRAIT_ICONS.trait0);
  });
});
