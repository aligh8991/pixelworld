import { describe, it, expect } from 'vitest';
import { T, B } from '../src/shared/constants';
import type { TileArrays } from '../src/shared/protocol';
import { BX } from '../src/shared/buildings';
import { flagImg, FLAG_KINDS, FLAG_PAD, FLAG_LEVELS, FLAG_PHASES } from '../src/render/art/flags';
import { flagSpotAt, FLAG_SPOT } from '../src/render/art/chunk';
import { cr, cb } from '../src/render/art/color';
import type { Img } from '../src/render/art/img';

function count(img: Img): number {
  let n = 0;
  for (let i = 0; i < img.px.length; i++) if (img.px[i] !== 0) n++;
  return n;
}

function diff(a: Img, b: Img): number {
  let d = 0;
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) d++;
  return d;
}

function world(): TileArrays {
  const size = 32;
  const n = size * size;
  return { size, type: new Uint8Array(n).fill(T.GRASS), res: new Uint8Array(n), bld: new Uint8Array(n), bvar: new Uint8Array(n), owner: new Int16Array(n).fill(-1), road: new Uint8Array(n) };
}

describe('flag cloth', () => {
  it('draws every kind, level and phase in the kingdom color inside its padding', () => {
    for (let kind = 0; kind < FLAG_KINDS.length; kind++) {
      const k = FLAG_KINDS[kind];
      for (let level = 0; level < FLAG_LEVELS; level++) {
        for (let phase = 0; phase < FLAG_PHASES; phase++) {
          const img = flagImg(kind, '#d9473f', level, phase);
          expect(img.w).toBe(k.w + FLAG_PAD * 2);
          expect(count(img)).toBeGreaterThan(k.w * 2);
          for (let y = 0; y < img.h; y++) expect(img.px[y * img.w + FLAG_PAD - 1]).toBe(0);
        }
      }
    }
    const red = flagImg(0, '#d9473f', 1, 0);
    const blue = flagImg(0, '#3f7fd9', 1, 0);
    let redder = 0;
    let bluer = 0;
    for (let i = 0; i < red.px.length; i++) {
      if (red.px[i] !== 0 && cr(red.px[i]) > cb(red.px[i]) + 40) redder++;
      if (blue.px[i] !== 0 && cb(blue.px[i]) > cr(blue.px[i]) + 40) bluer++;
    }
    expect(redder).toBeGreaterThan(20);
    expect(bluer).toBeGreaterThan(20);
  });

  it('waves from frame to frame, more in a hard gust than in calm air', () => {
    expect(diff(flagImg(0, '#d9473f', 2, 0), flagImg(0, '#d9473f', 2, 1))).toBeGreaterThan(5);
    const calm = diff(flagImg(0, '#d9473f', 0, 0), flagImg(0, '#d9473f', 0, 2));
    const gust = diff(flagImg(0, '#d9473f', 3, 0), flagImg(0, '#d9473f', 3, 2));
    expect(gust).toBeGreaterThan(calm);
  });
});

describe('flag places', () => {
  it('puts a banner on the town hall and none on plain ground or houses', () => {
    const t = world();
    t.bld[5 * 32 + 5] = B.CENTER;
    t.owner[5 * 32 + 5] = 0;
    expect(flagSpotAt(t, 5, 5)).toBe(true);
    expect(FLAG_SPOT.kind).toBe(1);
    expect(FLAG_SPOT.owner).toBe(0);
    expect(FLAG_SPOT.x).toBe(5 * 16 - 9);
    expect(flagSpotAt(t, 6, 5)).toBe(false);
    t.bld[8 * 32 + 8] = B.HOUSE;
    expect(flagSpotAt(t, 8, 8)).toBe(false);
  });

  it('flies the keep flag only once the whole keep stands, from its bottom-right tile', () => {
    const t = world();
    for (const [x, y] of [[9, 9], [10, 9], [9, 10], [10, 10]]) t.bld[y * 32 + x] = B.KEEP;
    t.bvar[10 * 32 + 10] = 3;
    expect(flagSpotAt(t, 10, 10)).toBe(true);
    expect(FLAG_SPOT.kind).toBe(0);
    expect(flagSpotAt(t, 9, 9)).toBe(false);
    t.bld[9 * 32 + 9] = 0;
    expect(flagSpotAt(t, 10, 10)).toBe(false);
  });

  it('flies barracks and archer tower banners from whole lots only', () => {
    const t = world();
    for (const [x0, y0, b] of [[3, 3, BX.BARRACKS], [12, 12, BX.ARCHERTOWER]]) {
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          t.bld[(y0 + dy) * 32 + x0 + dx] = b;
          t.bvar[(y0 + dy) * 32 + x0 + dx] = dy * 2 + dx;
        }
      }
    }
    expect(flagSpotAt(t, 4, 4)).toBe(true);
    expect(flagSpotAt(t, 3, 3)).toBe(false);
    expect(flagSpotAt(t, 13, 13)).toBe(true);
    t.bld[12 * 32 + 12] = 0;
    expect(flagSpotAt(t, 13, 13)).toBe(false);
  });

  it('flies a flag from stone gates only', () => {
    const t = world();
    t.bld[10 * 32 + 10] = B.GATE;
    t.bld[10 * 32 + 9] = B.WALL;
    t.bld[10 * 32 + 11] = B.WALL;
    t.bvar[10 * 32 + 10] = 1;
    expect(flagSpotAt(t, 10, 10)).toBe(true);
    expect(FLAG_SPOT.kind).toBe(2);
    t.bvar[10 * 32 + 10] = 0;
    expect(flagSpotAt(t, 10, 10)).toBe(false);
  });
});
