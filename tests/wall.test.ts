import { describe, it, expect } from 'vitest';
import { T } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { createRng } from '../src/sim/rng';
import { computeRingRadii, ringTiles, pickGate, gateAxis, wallCorners, rayHit, RAYS } from '../src/sim/castle';

function flat(): World {
  const size = 90;
  const n = size * size;
  return emptyWorld(2, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('wall design', () => {
  it('is a rounded polygon whose reach stays near the size asked for', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = flat();
      const radii = computeRingRadii(w, 45, 45, 12, createRng(seed));
      expect(radii.length).toBe(RAYS);
      for (const r of radii) {
        expect(r).toBeGreaterThanOrEqual(12 * 0.8 - 1.6);
        expect(r).toBeLessThanOrEqual(12 * 1.25 + 0.001);
      }
    }
  });

  it('runs straight across each avenue, with the gate on one of them', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = flat();
      const cx = 45;
      const cy = 45;
      const rng = createRng(seed);
      const radii = computeRingRadii(w, cx, cy, 12, rng);
      const tiles = ringTiles(w, radii, cx, cy);
      const ring = new Set(tiles);
      const n = w.size;
      // east and west: the wall tiles within two rows of the avenue all stand in one column
      for (const side of [1, -1]) {
        const cols = new Set<number>();
        for (const idx of tiles) {
          const x = idx % n;
          const y = (idx - x) / n;
          if (Math.abs(y - cy) <= 2 && (x - cx) * side > 0) cols.add(x);
        }
        expect(cols.size).toBe(1);
      }
      // south and north: the same for rows
      for (const side of [1, -1]) {
        const rows = new Set<number>();
        for (const idx of tiles) {
          const x = idx % n;
          const y = (idx - x) / n;
          if (Math.abs(x - cx) <= 2 && (y - cy) * side > 0) rows.add(y);
        }
        expect(rows.size).toBe(1);
      }
      const gate = pickGate(w, radii, cx, cy, tiles, rng);
      expect(ring.has(gate)).toBe(true);
      expect(gateAxis(w, ring, gate)).toBeGreaterThan(0);
      const gx = gate % n;
      const gy = (gate - gx) / n;
      expect(gx === cx || gy === cy).toBe(true);
    }
  });

  it('has sixteen corners and a ray from the middle leaves it once', () => {
    const pts = wallCorners(12, createRng(3));
    expect(pts.length).toBe(16);
    for (let i = 0; i < RAYS; i++) {
      const r = rayHit(pts, (i / RAYS) * Math.PI * 2);
      expect(r).toBeGreaterThan(8);
      expect(r).toBeLessThan(20);
    }
  });
});
