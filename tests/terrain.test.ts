import { describe, it, expect } from 'vitest';
import { T } from '../src/shared/constants';
import { generateWorld } from '../src/sim/worldgen';

// The land is made in big organized shapes: the height is smooth (hills round the mountains, a band of sand on the beach) and the biomes are big regions, with no specks.

const SIZE = 128;

function landOf(type: Uint8Array): number {
  let c = 0;
  for (let i = 0; i < type.length; i++) if (type[i] > T.OCEAN) c++;
  return c;
}

describe('terrain generation', () => {
  it('keeps the share of land for the style and gives the same world for the same seed', () => {
    const a = generateWorld(5, SIZE, 'continents').tiles;
    const b = generateWorld(5, SIZE, 'continents').tiles;
    expect(Array.from(a.type)).toEqual(Array.from(b.type));
    const share = landOf(a.type) / (SIZE * SIZE);
    expect(share).toBeGreaterThan(0.38);
    expect(share).toBeLessThan(0.46);
  });

  it('has a variety of ground, in big regions and with almost no lone tiles', () => {
    for (const seed of [3, 11]) {
      const type = generateWorld(seed, SIZE, 'continents').tiles.type;
      const kinds = new Set<number>();
      let land = 0;
      let lone = 0;
      let pairs = 0;
      let borders = 0;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const t = type[y * SIZE + x];
          if (t <= T.OCEAN) continue;
          land++;
          kinds.add(t);
          let same = 0;
          const near = [x > 0 ? type[y * SIZE + x - 1] : -1, x < SIZE - 1 ? type[y * SIZE + x + 1] : -1, y > 0 ? type[(y - 1) * SIZE + x] : -1, y < SIZE - 1 ? type[(y + 1) * SIZE + x] : -1];
          for (const o of near) if (o === t) same++;
          if (same === 0) lone++;
          if (x < SIZE - 1 && type[y * SIZE + x + 1] > T.OCEAN) {
            pairs++;
            if (type[y * SIZE + x + 1] !== t) borders++;
          }
          if (y < SIZE - 1 && type[(y + 1) * SIZE + x] > T.OCEAN) {
            pairs++;
            if (type[(y + 1) * SIZE + x] !== t) borders++;
          }
        }
      }
      expect(kinds.size, 'seed ' + seed).toBeGreaterThanOrEqual(5);
      expect(lone / land, 'lone tiles, seed ' + seed).toBeLessThan(0.01);
      expect(borders / pairs, 'borders, seed ' + seed).toBeLessThan(0.25);
    }
  });
});
