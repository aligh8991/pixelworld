import { describe, it, expect } from 'vitest';
import { T, B } from '../src/shared/constants';
import { generateWorld } from '../src/sim/worldgen';
import { emptyWorld } from '../src/sim/world';
import { wallable, canBuildAt } from '../src/sim/castle';
import { paintTerrain, PX } from '../src/render/art/terrain';
import { cr, cg, cb, ca } from '../src/render/art/color';

const NEW = [T.DESERT, T.SAVANNA, T.JUNGLE, T.TAIGA, T.TUNDRA, T.AUTUMN];

function worldOf(t: number) {
  const n = 32 * 32;
  return emptyWorld(1, 32, 'continents', new Uint8Array(n).fill(t), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('biomes', () => {
  it('generates all six new biomes, thick woods in the wet ones and almost none in the desert', () => {
    const seen = new Set<number>();
    const trees: Record<number, number> = {};
    const tiles: Record<number, number> = {};
    for (const [seed, style] of [[12345, 'continents'], [321, 'pangaea'], [5, 'islands']] as const) {
      const g = generateWorld(seed, 192, style).tiles;
      for (let i = 0; i < g.type.length; i++) {
        const t = g.type[i];
        seen.add(t);
        tiles[t] = (tiles[t] || 0) + 1;
        if (g.res[i] === 1) trees[t] = (trees[t] || 0) + 1;
      }
    }
    for (const t of NEW) expect(seen.has(t)).toBe(true);
    // the woods have a little room between the trees, so about two tiles in three carry a tree
    expect((trees[T.JUNGLE] || 0) / tiles[T.JUNGLE]).toBeGreaterThan(0.62);
    expect((trees[T.TAIGA] || 0) / tiles[T.TAIGA]).toBeGreaterThan(0.55);
    expect((trees[T.DESERT] || 0) / tiles[T.DESERT]).toBeLessThan(0.05);
  });

  it('lets people build and wall on every new ground', () => {
    for (const t of NEW) {
      const w = worldOf(t);
      expect(wallable(w, 5, 5)).toBe(true);
      expect(canBuildAt(w, 5, 5, B.HOUSE, 0)).toBe(true);
    }
  });

  it('plants fields only on fertile ground', () => {
    const farmable = [T.GRASS, T.SAVANNA, T.AUTUMN];
    for (const t of [T.GRASS, ...NEW]) expect(canBuildAt(worldOf(t), 5, 5, B.FARM, 0)).toBe(farmable.includes(t));
  });

  it('paints every new biome fully opaque and in its own colors', () => {
    const means: number[][] = [];
    for (const t of NEW) {
      const w = worldOf(t);
      const out = new Uint32Array(PX * PX);
      paintTerrain(w, 0, 0, new Int8Array(0), out);
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < out.length; i++) {
        expect(ca(out[i])).toBe(255);
        r += cr(out[i]);
        g += cg(out[i]);
        b += cb(out[i]);
      }
      means.push([r / out.length, g / out.length, b / out.length]);
    }
    for (let i = 0; i < means.length; i++) {
      for (let j = i + 1; j < means.length; j++) {
        const d = Math.hypot(means[i][0] - means[j][0], means[i][1] - means[j][1], means[i][2] - means[j][2]);
        expect(d).toBeGreaterThan(12);
      }
    }
  });
});
