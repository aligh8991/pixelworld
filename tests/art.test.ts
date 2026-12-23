import { describe, it, expect } from 'vitest';
import { T, R, B, CHUNK, TILE } from '../src/shared/constants';
import type { TileArrays } from '../src/shared/protocol';
import { paintChunk, treeSpriteFor, CHUNK_PX, OV, paintOverviewTile, kingdomColors } from '../src/render/art/chunk';
import { paintLiquid, LIQ_FRAMES } from '../src/render/art/terrain';
import { treeSprite, pineSprite, peakSprite, houseSprite, wallSprite, gateSprite, keepSprite, boulderSprite } from '../src/render/art/objects';
import { cr, cg, cb, ca } from '../src/render/art/color';
import type { Img, Sprite } from '../src/render/art/img';

function view(size: number, fill: number): TileArrays {
  const n = size * size;
  return { size, type: new Uint8Array(n).fill(fill), res: new Uint8Array(n), bld: new Uint8Array(n), bvar: new Uint8Array(n), owner: new Int16Array(n).fill(-1), road: new Uint8Array(n) };
}

function luma(c: number): number {
  return 0.3 * cr(c) + 0.59 * cg(c) + 0.11 * cb(c);
}

function seaFrames(): Uint32Array[] {
  const out: Uint32Array[] = [];
  for (let k = 0; k < LIQ_FRAMES; k++) out.push(new Uint32Array((CHUNK_PX / 2) * (CHUNK_PX / 2)));
  return out;
}

function bounds(img: Img) {
  let x0 = 9999;
  let y0 = 9999;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.px[y * img.w + x] !== 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function meanLuma(img: Img, x0: number, x1: number, y0: number, y1: number): number {
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const c = img.px[y * img.w + x];
      if (c !== 0 && ca(c) === 255) {
        sum += luma(c);
        n++;
      }
    }
  }
  return n ? sum / n : 0;
}

describe('terrain painting', () => {
  it('is deterministic and fully opaque inside the map', () => {
    const v = view(32, T.GRASS);
    const a = new Uint32Array(CHUNK_PX * CHUNK_PX);
    const b = new Uint32Array(CHUNK_PX * CHUNK_PX);
    paintChunk(a, v, 0, 0, new Int8Array(0));
    paintChunk(b, v, 0, 0, new Int8Array(0));
    expect(Array.from(a.slice(0, 500))).toEqual(Array.from(b.slice(0, 500)));
    for (let i = 0; i < a.length; i += 97) expect(ca(a[i])).toBe(255);
  });

  it('uses many shades of green on plain grass (no flat tiles)', () => {
    const v = view(32, T.GRASS);
    const a = new Uint32Array(CHUNK_PX * CHUNK_PX);
    paintChunk(a, v, 0, 0, new Int8Array(0));
    const seen: Record<number, boolean> = {};
    for (let i = 0; i < a.length; i++) seen[a[i]] = true;
    expect(Object.keys(seen).length).toBeGreaterThanOrEqual(5);
  });

  it('draws foam where water meets land, in every frame of the sea layer', () => {
    const v = view(32, T.OCEAN);
    for (let y = 0; y < 32; y++) for (let x = 16; x < 32; x++) v.type[y * 32 + x] = T.GRASS;
    const frames = seaFrames();
    expect(paintLiquid(v, 0, 0, frames)).toBe(true);
    for (let k = 0; k < LIQ_FRAMES; k++) {
      let bright = 0;
      for (let i = 0; i < frames[k].length; i++) if (luma(frames[k][i]) > 225) bright++;
      expect(bright).toBeGreaterThan(40);
    }
  });

  it('animates the sea between frames and leaves the land layer see-through over water', () => {
    const sea = view(32, T.OCEAN);
    const frames = seaFrames();
    expect(paintLiquid(sea, 0, 0, frames)).toBe(true);
    let diff = 0;
    for (let i = 0; i < frames[0].length; i++) if (frames[0][i] !== frames[1][i]) diff++;
    expect(diff).toBeGreaterThan(500);
    const land = new Uint32Array(CHUNK_PX * CHUNK_PX);
    paintChunk(land, sea, 0, 0, new Int8Array(0));
    for (let i = 0; i < land.length; i++) expect(land[i]).toBe(0);
    expect(paintLiquid(view(32, T.GRASS), 0, 0, seaFrames())).toBe(false);
  });

  it('tints and outlines kingdom territory', () => {
    const v = view(32, T.GRASS);
    const plain = new Uint32Array(CHUNK_PX * CHUNK_PX);
    const owned = new Uint32Array(CHUNK_PX * CHUNK_PX);
    paintChunk(plain, v, 0, 0, new Int8Array(2));
    for (let y = 4; y < 10; y++) for (let x = 4; x < 10; x++) v.owner[y * 32 + x] = 0;
    paintChunk(owned, v, 0, 0, new Int8Array(2));
    let diff = 0;
    for (let i = 0; i < plain.length; i++) if (plain[i] !== owned[i]) diff++;
    expect(diff).toBeGreaterThan(3000);
  });

  it('leaves trees out of the chunk: they are drawn as separate swaying sprites', () => {
    const v = view(64, T.GRASS);
    const a = new Uint32Array(CHUNK_PX * CHUNK_PX);
    const b = new Uint32Array(CHUNK_PX * CHUNK_PX);
    paintChunk(a, v, 1, 0, new Int8Array(0));
    v.res[5 * 64 + CHUNK - 1] = R.TREE;
    paintChunk(b, v, 1, 0, new Int8Array(0));
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    expect(diff).toBe(0);
    // grass grows round trees and birches; at least some of them cover more than a tile
    let widest = 0;
    for (let h = 1; h < 200; h++) widest = Math.max(widest, bounds(treeSpriteFor(T.GRASS, h * 7919).img).w);
    expect(widest).toBeGreaterThanOrEqual(22);
    expect(bounds(treeSpriteFor(T.SNOW, 3).img).w).toBeGreaterThan(16);
  });

  it('paints an overview tile at OV x OV pixels', () => {
    const v = view(8, T.GRASS);
    const S = 8 * OV;
    const buf = new Uint32Array(S * S);
    paintOverviewTile(buf, S, v, 2, 3, kingdomColors(new Int8Array(0)));
    for (let j = 0; j < OV; j++) for (let i = 0; i < OV; i++) expect(buf[(3 * OV + j) * S + 2 * OV + i]).not.toBe(0);
  });
});

describe('object sprites', () => {
  it('makes trees that cover more than one tile', () => {
    const s: Sprite = treeSprite(0);
    const b = bounds(s.img);
    expect(b.w).toBeGreaterThanOrEqual(22);
    expect(b.h).toBeGreaterThanOrEqual(26);
    expect(b.w).toBeGreaterThan(TILE);
    expect(s.ax).toBeLessThan(s.img.w);
    expect(s.ay).toBeLessThan(s.img.h);
  });

  it('lights trees from the top left', () => {
    const img = treeSprite(1).img;
    const left = meanLuma(img, 5, 14, 3, 18);
    const right = meanLuma(img, 16, 25, 3, 18);
    expect(left).toBeGreaterThan(right);
  });

  it('varies between tree variants', () => {
    const a = treeSprite(0).img.px;
    const b = treeSprite(1).img.px;
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    expect(diff).toBeGreaterThan(50);
    expect(pineSprite(0, false).img.w).toBeGreaterThan(20);
  });

  it('makes mountain peaks several tiles wide with snow caps when asked', () => {
    const rock = peakSprite(0, false);
    const snow = peakSprite(0, true);
    const b = bounds(rock.img);
    expect(b.w).toBeGreaterThanOrEqual(40);
    expect(b.h).toBeGreaterThanOrEqual(30);
    expect(meanLuma(snow.img, 0, snow.img.w, 0, 16)).toBeGreaterThan(meanLuma(rock.img, 0, rock.img.w, 0, 16));
  });

  it('draws houses in the kingdom color', () => {
    const red = houseSprite(0, '#d9473f').img;
    const blue = houseSprite(0, '#3f7fd9').img;
    let redder = 0;
    let bluer = 0;
    for (let y = 3; y < 15; y++) {
      for (let x = 2; x < 28; x++) {
        const r = red.px[y * red.w + x];
        const b = blue.px[y * blue.w + x];
        if (r !== 0 && cr(r) > cb(r) + 30) redder++;
        if (b !== 0 && cb(b) > cr(b) + 30) bluer++;
      }
    }
    expect(redder).toBeGreaterThan(40);
    expect(bluer).toBeGreaterThan(40);
    expect(bounds(houseSprite(2, '#d9473f').img).w).toBeGreaterThanOrEqual(24);
  });

  it('autotiles walls and cuts a passage through gates', () => {
    const lone = bounds(wallSprite(true, 0).img);
    const run = bounds(wallSprite(true, 10).img);
    expect(run.w).toBe(16);
    expect(lone.w).toBeLessThan(16);
    const wall = wallSprite(false, 10).img;
    const gate = gateSprite(false, 10, '#d9473f').img;
    let diff = 0;
    for (let i = 0; i < wall.px.length; i++) if (wall.px[i] !== gate.px[i]) diff++;
    expect(diff).toBeGreaterThan(60);
  });

  it('gives the keep height and keeps rocks small', () => {
    const k = bounds(keepSprite('#d9473f').img);
    expect(k.w).toBeGreaterThanOrEqual(30);
    expect(k.h).toBeGreaterThanOrEqual(40);
    expect(bounds(boulderSprite(0, true).img).w).toBeLessThan(24);
    expect(B.KEEP).toBe(7);
  });
});
