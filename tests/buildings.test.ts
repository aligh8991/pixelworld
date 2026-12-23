import { describe, it, expect } from 'vitest';
import { T, B, TILE } from '../src/shared/constants';
import type { TileArrays } from '../src/shared/protocol';
import { BUILDING_KEYS, BUILDING_LABELS, BX, isKitBuilding } from '../src/shared/buildings';
import { buildingSprite, windmillSprite, HOUSE_TIER_COUNT } from '../src/render/art/buildings';
import { paintChunk, CHUNK_PX } from '../src/render/art/chunk';
import type { Img } from '../src/render/art/img';

const COLORS = ['#d9473f', '#3f7fd9', '#e8b832', '#8b5bc4'];

function count(img: Img): number {
  let n = 0;
  for (let i = 0; i < img.px.length; i++) if (img.px[i] !== 0) n++;
  return n;
}

function diff(a: Img, b: Img): number {
  let d = 0;
  const len = Math.max(a.px.length, b.px.length);
  for (let i = 0; i < len; i++) if (a.px[i] !== b.px[i]) d++;
  return d;
}

describe('building registry', () => {
  it('names every building and marks the new ones', () => {
    expect(BUILDING_KEYS.length).toBe(BUILDING_LABELS.length);
    expect(BX.HARBOR).toBe(BUILDING_KEYS.length - 1);
    expect(isKitBuilding(B.HOUSE)).toBe(false);
    expect(isKitBuilding(BX.WINDMILL)).toBe(true);
    expect(isKitBuilding(BX.HARBOR + 1)).toBe(false);
  });
});

describe('building sprites', () => {
  it('draws every building for every race inside a sensible box', () => {
    for (let id = 1; id < BUILDING_KEYS.length; id++) {
      const key = BUILDING_KEYS[id];
      if (['farm', 'palisade', 'wall', 'gate', 'keep', 'stockpile'].indexOf(key) >= 0) continue;
      for (let race = 0; race < 4; race++) {
        const s = buildingSprite(key, race, COLORS[race], 2);
        expect(count(s.img)).toBeGreaterThan(150);
        expect(s.img.w).toBeLessThan(64);
        expect(s.img.h).toBeLessThan(64);
        expect(s.ax).toBeLessThan(s.img.w);
        expect(s.ay).toBeLessThan(s.img.h);
      }
    }
  });

  it('grows house tiers from tent to manor', () => {
    expect(HOUSE_TIER_COUNT).toBe(5);
    for (let race = 0; race < 4; race++) {
      const sizes: number[] = [];
      for (let tier = 1; tier < HOUSE_TIER_COUNT; tier++) sizes.push(count(buildingSprite('house', race, COLORS[race], tier).img));
      for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
      expect(count(buildingSprite('house', race, COLORS[race], 0).img)).toBeGreaterThan(150);
    }
  });

  it('gives each race its own look for every building', () => {
    for (const key of ['house', 'townhall', 'windmill', 'temple', 'archertower', 'harbor']) {
      for (let a = 0; a < 4; a++) {
        for (let b = a + 1; b < 4; b++) {
          const d = diff(buildingSprite(key, a, '#3f7fd9', 2).img, buildingSprite(key, b, '#3f7fd9', 2).img);
          expect(d).toBeGreaterThan(60);
        }
      }
    }
  });

  it('shows the kingdom color', () => {
    for (let race = 0; race < 4; race++) {
      const red = buildingSprite('townhall', race, '#d9473f', 2).img;
      const blue = buildingSprite('townhall', race, '#3f7fd9', 2).img;
      expect(diff(red, blue)).toBeGreaterThan(30);
    }
  });

  it('turns the windmill sails', () => {
    const a = windmillSprite(0, '#d9473f', 0).img;
    const b = windmillSprite(0, '#d9473f', 2).img;
    expect(diff(a, b)).toBeGreaterThan(20);
  });
});

describe('map painting with the new buildings', () => {
  it('draws a windmill and a town hall into a chunk', () => {
    const size = 32;
    const n = size * size;
    const tiles: TileArrays = { size, type: new Uint8Array(n).fill(T.GRASS), res: new Uint8Array(n), bld: new Uint8Array(n), bvar: new Uint8Array(n), owner: new Int16Array(n).fill(-1), road: new Uint8Array(n) };
    const km = new Int8Array([1, 0]);
    const plain = new Uint32Array(CHUNK_PX * CHUNK_PX);
    paintChunk(plain, tiles, 0, 0, km);
    for (let y = 4; y < 8; y++) for (let x = 4; x < 8; x++) tiles.owner[y * size + x] = 0;
    tiles.bld[5 * size + 5] = BX.WINDMILL;
    tiles.bld[5 * size + 7] = B.CENTER;
    const withB = new Uint32Array(CHUNK_PX * CHUNK_PX);
    paintChunk(withB, tiles, 0, 0, km);
    let d = 0;
    for (let i = 0; i < plain.length; i++) if (plain[i] !== withB[i]) d++;
    expect(d).toBeGreaterThan(800);
    expect(TILE).toBe(16);
  });
});
