import { describe, it, expect } from 'vitest';
import { T, TILE, CHUNK } from '../src/shared/constants';
import type { TileArrays } from '../src/shared/protocol';
import { paintChunk } from '../src/render/art/chunk';
import { paintRoads, roadMask } from '../src/render/art/roads';
import { PX } from '../src/render/art/terrain';

function tiles(withRoad: boolean): TileArrays {
  const n = CHUNK;
  const t: TileArrays = { size: n, type: new Uint8Array(n * n).fill(T.GRASS), res: new Uint8Array(n * n), bld: new Uint8Array(n * n), bvar: new Uint8Array(n * n), owner: new Int16Array(n * n).fill(-1) };
  if (withRoad) t.road = new Uint8Array(n * n);
  return t;
}

const SENTINEL = 0xff123456;

describe('road art', () => {
  it('joins road tiles and leaves the rest of the ground alone', () => {
    const t = tiles(true);
    const n = t.size;
    (t.road as Uint8Array)[3 * n + 3] = 1;
    (t.road as Uint8Array)[3 * n + 4] = 1;
    expect(roadMask(t, 3, 3)).toBe(2);
    expect(roadMask(t, 4, 3)).toBe(8);
    const out = new Uint32Array(PX * PX).fill(SENTINEL);
    paintRoads(out, t, 0, 0);
    const at = (tx: number, ty: number, i: number, j: number): number => out[(ty * TILE + j) * PX + tx * TILE + i];
    // the middle of both tiles and the join between them are road, the corner of the tile is not, and a far tile is untouched
    expect(at(3, 3, TILE / 2, TILE / 2)).not.toBe(SENTINEL);
    expect(at(3, 3, TILE - 1, TILE / 2)).not.toBe(SENTINEL);
    expect(at(4, 3, 0, TILE / 2)).not.toBe(SENTINEL);
    expect(at(3, 3, 0, 0)).toBe(SENTINEL);
    expect(at(3, 3, TILE / 2, 0)).toBe(SENTINEL);
    expect(at(8, 8, TILE / 2, TILE / 2)).toBe(SENTINEL);
  });

  it('paints stone roads differently from dirt roads and does nothing without a road layer', () => {
    const a = tiles(true);
    const b = tiles(true);
    const n = a.size;
    (a.road as Uint8Array)[3 * n + 3] = 1;
    (b.road as Uint8Array)[3 * n + 3] = 2;
    const oa = new Uint32Array(PX * PX).fill(SENTINEL);
    const ob = new Uint32Array(PX * PX).fill(SENTINEL);
    paintRoads(oa, a, 0, 0);
    paintRoads(ob, b, 0, 0);
    let differ = 0;
    for (let i = 0; i < oa.length; i++) if (oa[i] !== ob[i]) differ++;
    expect(differ).toBeGreaterThan(10);
    const none = new Uint32Array(PX * PX).fill(SENTINEL);
    paintRoads(none, tiles(false), 0, 0);
    expect(none.every((v) => v === SENTINEL)).toBe(true);
  });

  it('shows up in a painted chunk', () => {
    const plain = tiles(true);
    const roaded = tiles(true);
    (roaded.road as Uint8Array)[3 * roaded.size + 3] = 1;
    const a = new Uint32Array(PX * PX);
    const b = new Uint32Array(PX * PX);
    paintChunk(a, plain, 0, 0, new Int8Array(0));
    paintChunk(b, roaded, 0, 0, new Int8Array(0));
    let differ = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differ++;
    expect(differ).toBeGreaterThan(20);
  });
});
