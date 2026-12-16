import { describe, it, expect } from 'vitest';
import { T, R } from '../src/shared/constants';
import { generateWorld } from '../src/sim/worldgen';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { applyBrush } from '../src/sim/step';

function flat(type: number): World {
  const size = 64;
  const n = size * size;
  return emptyWorld(1, size, 'continents', new Uint8Array(n).fill(type), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

const at = (w: World, x: number, y: number): number => w.type[y * w.size + x];

describe('map tools', () => {
  it('raise the ground one step at a time and lower it again', () => {
    const w = flat(T.GRASS);
    applyBrush(w, { kind: 'map', op: 'raise' }, 30.5, 30.5, 1);
    expect(at(w, 30, 30)).toBe(T.HILLS);
    expect(at(w, 40, 40)).toBe(T.GRASS);
    applyBrush(w, { kind: 'map', op: 'raise' }, 30.5, 30.5, 1);
    expect(at(w, 30, 30)).toBe(T.MOUNTAIN);
    applyBrush(w, { kind: 'map', op: 'raise' }, 30.5, 30.5, 1);
    expect(at(w, 30, 30)).toBe(T.MOUNTAIN);
    applyBrush(w, { kind: 'map', op: 'lower' }, 30.5, 30.5, 1);
    expect(at(w, 30, 30)).toBe(T.HILLS);
    const sea = flat(T.OCEAN);
    applyBrush(sea, { kind: 'map', op: 'raise' }, 30.5, 30.5, 1);
    expect(at(sea, 30, 30)).toBe(T.SAND);
    applyBrush(sea, { kind: 'map', op: 'lower' }, 30.5, 30.5, 1);
    applyBrush(sea, { kind: 'map', op: 'lower' }, 30.5, 30.5, 1);
    expect(at(sea, 30, 30)).toBe(T.DEEP);
    applyBrush(sea, { kind: 'map', op: 'lower' }, 30.5, 30.5, 1);
    expect(at(sea, 30, 30)).toBe(T.DEEP);
  });

  it('smooth out a lone odd tile', () => {
    const w = flat(T.GRASS);
    w.type[30 * 64 + 30] = T.MOUNTAIN;
    applyBrush(w, { kind: 'map', op: 'smooth' }, 30.5, 30.5, 1);
    expect(at(w, 30, 30)).toBe(T.GRASS);
    expect(at(w, 31, 30)).toBe(T.GRASS);
  });

  it('stamp an island with a shore into the sea and leave the rest of the sea alone', () => {
    const w = flat(T.OCEAN);
    applyBrush(w, { kind: 'map', op: 'island' }, 30.5, 30.5, 1);
    expect(at(w, 30, 30)).toBe(T.GRASS);
    let sand = 0;
    for (let y = 20; y < 41; y++) for (let x = 20; x < 41; x++) if (at(w, x, y) === T.SAND) sand++;
    expect(sand).toBeGreaterThan(5);
    expect(at(w, 50, 50)).toBe(T.OCEAN);
    expect(at(w, 30, 38)).toBe(T.OCEAN);
    applyBrush(w, { kind: 'map', op: 'island' }, 10.5, 10.5, 4);
    expect(at(w, 10, 16)).toBe(T.GRASS);
  });
});

describe('world options', () => {
  it('change nothing when left out', () => {
    const a = generateWorld(11, 96, 'continents');
    const b = generateWorld(11, 96, 'continents', {});
    const c = generateWorld(11, 96, 'continents', { land: 1, ores: 1, animals: 1, blank: 'none' });
    expect(Array.from(b.tiles.type)).toEqual(Array.from(a.tiles.type));
    expect(Array.from(b.tiles.res)).toEqual(Array.from(a.tiles.res));
    expect(b.animals.length).toBe(a.animals.length);
    expect(Array.from(c.tiles.res)).toEqual(Array.from(a.tiles.res));
    expect(c.animals.length).toBe(a.animals.length);
  });

  it('make blank oceans and meadows with nothing on them', () => {
    const sea = generateWorld(11, 64, 'islands', { blank: 'ocean' });
    expect(Array.from(new Set(sea.tiles.type))).toEqual([T.OCEAN]);
    expect(Array.from(new Set(sea.tiles.res))).toEqual([R.NONE]);
    expect(sea.animals.length).toBe(0);
    const meadow = generateWorld(11, 64, 'islands', { blank: 'grass' });
    expect(Array.from(new Set(meadow.tiles.type))).toEqual([T.GRASS]);
    expect(meadow.animals.length).toBe(0);
  });

  it('make more or less land', () => {
    const land = (o: number): number => {
      const g = generateWorld(5, 96, 'continents', { land: o }).tiles.type;
      let c = 0;
      for (const t of g) if (t > T.OCEAN) c++;
      return c;
    };
    expect(land(1.3)).toBeGreaterThan(land(1));
    expect(land(1)).toBeGreaterThan(land(0.7));
  });

  it('make no ores, usual ores or rich ores, and fewer or more animals', () => {
    const ores = (level: number): number => {
      let c = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const g = generateWorld(seed, 128, 'continents', { ores: level }).tiles.res;
        for (const r of g) if (r === R.COPPER || r === R.GOLD || r === R.GEMS) c++;
      }
      return c;
    };
    expect(ores(0)).toBe(0);
    expect(ores(1)).toBeGreaterThan(0);
    expect(ores(2)).toBeGreaterThan(ores(1));
    expect(generateWorld(3, 128, 'continents', { animals: 0 }).animals.length).toBe(0);
    expect(generateWorld(3, 128, 'continents', { animals: 2 }).animals.length).toBeGreaterThan(0);
  });
});
