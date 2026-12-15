import { describe, it, expect } from 'vitest';
import { T, B, TILE } from '../src/shared/constants';
import type { TileArrays } from '../src/shared/protocol';
import { collectAmbient, createAmbientBuf, AK, MAX_AMBIENT } from '../src/render/ambient';

function world(): TileArrays {
  const size = 40;
  const n = size * size;
  const type = new Uint8Array(n).fill(T.OCEAN);
  for (let y = 8; y < 32; y++) for (let x = 8; x < 32; x++) type[y * size + x] = T.GRASS;
  for (let y = 14; y < 17; y++) for (let x = 14; x < 17; x++) type[y * size + x] = T.LAVA;
  const bld = new Uint8Array(n);
  const bvar = new Uint8Array(n);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2; i++) {
      bld[(22 + j) * size + 22 + i] = B.HOUSE;
      bvar[(22 + j) * size + 22 + i] = (j * 2 + i) | (1 << 2);
    }
  }
  return { size, type, res: new Uint8Array(n), bld, bvar, owner: new Int16Array(n).fill(-1) };
}

describe('ambient life', () => {
  it('puts sparkles and waves on the sea, embers on lava and smoke over roofs', () => {
    const w = world();
    const buf = createAmbientBuf();
    const seen: Record<number, number> = {};
    for (const now of [0, 700, 1500, 2300, 3100, 4000]) {
      collectAmbient(w, 0, 0, w.size * TILE, w.size * TILE, now, false, buf);
      expect(buf.n).toBeLessThanOrEqual(MAX_AMBIENT);
      for (let i = 0; i < buf.n; i++) {
        const k = buf.kind[i];
        seen[k] = (seen[k] || 0) + 1;
        expect(buf.alpha[i]).toBeGreaterThan(0);
        expect(buf.alpha[i]).toBeLessThanOrEqual(1);
        const tx = Math.floor(buf.x[i] / TILE);
        const ty = Math.floor(buf.y[i] / TILE);
        const t = w.type[Math.max(0, Math.min(w.size - 1, ty)) * w.size + Math.max(0, Math.min(w.size - 1, tx))];
        if (k === AK.GLINT) expect(t).toBeLessThanOrEqual(T.OCEAN);
        if (k === AK.EMBER) expect(t === T.LAVA || ty === 13 || ty === 14).toBe(true);
        if (k === AK.SMOKE) {
          expect(tx).toBeGreaterThanOrEqual(21);
          expect(tx).toBeLessThanOrEqual(24);
        }
      }
    }
    expect(seen[AK.GLINT]).toBeGreaterThan(20);
    expect(seen[AK.WAVE_H]).toBeGreaterThan(10);
    expect(seen[AK.WAVE_V]).toBeGreaterThan(10);
    expect(seen[AK.LAVA_GLOW]).toBeGreaterThan(5);
  });

  it('only draws what is in view, and fewer sparkles when sparse', () => {
    const w = world();
    const a = createAmbientBuf();
    const b = createAmbientBuf();
    collectAmbient(w, 0, 0, 10 * TILE, 10 * TILE, 500, false, a);
    for (let i = 0; i < a.n; i++) {
      expect(a.x[i]).toBeLessThan(13 * TILE);
      expect(a.y[i]).toBeLessThan(14 * TILE);
    }
    const c = createAmbientBuf();
    collectAmbient(w, 0, 0, w.size * TILE, w.size * TILE, 500, false, b);
    collectAmbient(w, 0, 0, w.size * TILE, w.size * TILE, 500, true, c);
    let gb = 0;
    let gc = 0;
    for (let i = 0; i < b.n; i++) if (b.kind[i] === AK.GLINT) gb++;
    for (let i = 0; i < c.n; i++) if (c.kind[i] === AK.GLINT) gc++;
    expect(gc).toBeLessThan(gb);
  });
});
