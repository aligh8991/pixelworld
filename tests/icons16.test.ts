import { describe, it, expect } from 'vitest';
import { TRAIT_ICONS } from '../src/ui/traitIcons';
import { INTERFACE_ICONS } from '../src/ui/interfaceIcons';
import { TOOL_ICONS } from '../src/ui/toolIcons';
import { ICONS } from '../src/ui/pixelIcons';
import { TRAITS, GENES } from '../src/shared/traits';

const INK = '#1f1620';
const SETS: Record<string, Record<string, { rows: string[]; palette: Record<string, string> }>> = { creature: TRAIT_ICONS, interface: INTERFACE_ICONS, tools: TOOL_ICONS };

describe('the icons on the 16 by 16 grid', () => {
  it('has an icon for every trait, every gene and the dna tab, and for the stats of the window', () => {
    for (const t of TRAITS) expect(TRAIT_ICONS['trait' + t.id]).toBeDefined();
    for (const g of GENES) expect(TRAIT_ICONS['gene' + g.id]).toBeDefined();
    for (const n of ['dna', 'heart', 'bread', 'sword', 'shield', 'boot', 'cake', 'clock', 'banner', 'crown', 'star', 'swords', 'bolt', 'eye', 'scroll', 'skull']) expect(TRAIT_ICONS[n]).toBeDefined();
  });

  it('has every icon the interface asks for by name', () => {
    const names = ['dagger', 'person', 'house', 'log', 'rock', 'keep', 'coin', 'pencil', 'gift', 'door', 'book', 'disk', 'scales', 'gear', 'menu', 'pause', 'play', 'sun', 'moon', 'auto'];
    for (const n of names) expect(INTERFACE_ICONS[n], n).toBeDefined();
  });

  it('has an icon for every tool of the dock that is not the art of the map', () => {
    const names = ['hand', 'wreck', 'rain', 'snow', 'heat', 'clear', 'lightning', 'fire', 'putout', 'meteor', 'quake', 'magnet', 'clearres', 'raise', 'lower', 'smooth', 'island', 'ore'];
    for (const n of names) expect(TOOL_ICONS['tool_' + n], n).toBeDefined();
    expect(Object.keys(TOOL_ICONS).length).toBe(names.length);
    expect(ICONS.skull).toBeDefined();
    expect(ICONS.pencil).toBeDefined();
    expect(ICONS.scales).toBeDefined();
    expect(TOOL_ICONS.tool_ore.palette.c).toBeDefined();
  });

  it('is 16 rows of 16 letters, every letter has a colour, and the ink outline is there', () => {
    for (const set of Object.keys(SETS)) {
      for (const name of Object.keys(SETS[set])) {
        const art = SETS[set][name];
        expect(art.rows.length, name).toBe(16);
        for (const r of art.rows) expect(r.length, name).toBe(16);
        const used = new Set(art.rows.join('').split(''));
        used.forEach((c) => {
          if (c !== '.') expect(art.palette[c], name + ' letter ' + c).toBeDefined();
        });
        expect(art.palette.o, name).toBe(INK);
        expect(art.rows.join('')).toContain('o');
      }
    }
  });

  it('has no loose pixel in any icon', () => {
    for (const set of Object.keys(SETS)) {
      for (const name of Object.keys(SETS[set])) {
        const rows = SETS[set][name].rows;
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
    }
  });

  it('puts all of them in the icon set, and every icon of the set is on the grid', () => {
    expect(ICONS.heart.rows.length).toBe(16);
    expect(ICONS.trait0).toBe(TRAIT_ICONS.trait0);
    expect(ICONS.house).toBe(INTERFACE_ICONS.house);
    expect(ICONS.tool_rain).toBe(TOOL_ICONS.tool_rain);
    for (const name of Object.keys(ICONS)) {
      expect(ICONS[name].rows.length, name).toBe(16);
      expect(ICONS[name].rows[0].length, name).toBe(16);
    }
  });
});
