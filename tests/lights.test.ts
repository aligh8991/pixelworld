import { describe, it, expect } from 'vitest';
import { T, B, CHUNK } from '../src/shared/constants';
import type { TileArrays } from '../src/shared/protocol';
import { BX } from '../src/shared/buildings';
import { paintChunk, CHUNK_PX, LIGHT } from '../src/render/art/chunk';

function world(): TileArrays {
  const size = CHUNK * 2;
  const n = size * size;
  return { size, type: new Uint8Array(n).fill(T.GRASS), res: new Uint8Array(n), bld: new Uint8Array(n), bvar: new Uint8Array(n), owner: new Int16Array(n).fill(-1), road: new Uint8Array(n) };
}

describe('building lights', () => {
  it('lights the town hall and a smithy once each, and nothing in an empty world', () => {
    const t = world();
    const km = new Int8Array([1, 0]);
    const out = new Uint32Array(CHUNK_PX * CHUNK_PX);
    const none: number[] = [];
    paintChunk(out, t, 0, 0, km, none);
    expect(none.length).toBe(0);
    t.bld[5 * t.size + 5] = B.CENTER;
    t.owner[5 * t.size + 5] = 0;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const i = (8 + dy) * t.size + 8 + dx;
        t.bld[i] = BX.SMITHY;
        t.bvar[i] = dy * 2 + dx;
        t.owner[i] = 0;
      }
    }
    const lights: number[] = [];
    paintChunk(out, t, 0, 0, km, lights);
    // two lights, four numbers each: x, y, radius, kind
    expect(lights.length).toBe(8);
    expect(lights[3]).toBe(LIGHT.WINDOW);
    expect(lights[7]).toBe(LIGHT.FORGE);
    expect(lights[2]).toBeGreaterThanOrEqual(9);
    expect(lights[2]).toBeLessThanOrEqual(26);
    // the smithy glows around its own tiles
    expect(Math.abs(lights[4] - 9 * 16)).toBeLessThan(40);
  });

  it('lists a light only in the chunk that owns the building tile', () => {
    const t = world();
    const km = new Int8Array([1, 0]);
    t.bld[5 * t.size + (CHUNK - 1)] = B.CENTER;
    t.owner[5 * t.size + (CHUNK - 1)] = 0;
    const out = new Uint32Array(CHUNK_PX * CHUNK_PX);
    const first: number[] = [];
    const second: number[] = [];
    paintChunk(out, t, 0, 0, km, first);
    paintChunk(out, t, 1, 0, km, second);
    expect(first.length).toBe(4);
    expect(second.length).toBe(0);
  });
});
