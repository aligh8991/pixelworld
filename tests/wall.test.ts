import { describe, it, expect } from 'vitest';
import { T, B } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World, Kingdom } from '../src/sim/world';
import { createRng } from '../src/sim/rng';
import { computeRingRadii, ringTiles, pickGates, gateAxis, wallCorners, rayHit, gatesFor, planPalisade, RAYS } from '../src/sim/castle';

function flat(): World {
  const size = 90;
  const n = size * size;
  return emptyWorld(2, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function settlement(city: boolean, pop: number): Kingdom {
  return { id: 0, cx: 45, cy: 45, plan: [], pop, city, ring: [], radii: null, gate: -1, stage: 1 } as unknown as Kingdom;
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
      // east and west: the wall tiles within one row of the avenue all stand in one column
      for (const side of [1, -1]) {
        const cols = new Set<number>();
        for (const idx of tiles) {
          const x = idx % n;
          const y = (idx - x) / n;
          if (Math.abs(y - cy) <= 1 && (x - cx) * side > 0) cols.add(x);
        }
        expect(cols.size).toBe(1);
      }
      // south and north: the same for rows
      for (const side of [1, -1]) {
        const rows = new Set<number>();
        for (const idx of tiles) {
          const x = idx % n;
          const y = (idx - x) / n;
          if (Math.abs(x - cx) <= 1 && (y - cy) * side > 0) rows.add(y);
        }
        expect(rows.size).toBe(1);
      }
      const gate = pickGates(w, radii, cx, cy, tiles, rng, 1)[0];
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

describe('gates', () => {
  it('are one for a village, three for a city and four for a big city', () => {
    expect(gatesFor(settlement(false, 100))).toBe(1);
    expect(gatesFor(settlement(true, 120))).toBe(3);
    expect(gatesFor(settlement(true, 150))).toBe(4);
  });

  it('stand on different avenues in a city, each on a straight stretch of wall, and are planned as gates', () => {
    for (const pop of [120, 200]) {
      const w = flat();
      const kd = settlement(true, pop);
      planPalisade(w, kd);
      const gates = kd.gates as number[];
      expect(gates.length).toBe(gatesFor(kd));
      expect(new Set(gates).size).toBe(gates.length);
      expect(kd.gate).toBe(gates[0]);
      const ring = new Set(kd.ring);
      const n = w.size;
      const directions = new Set<string>();
      for (const g of gates) {
        expect(ring.has(g)).toBe(true);
        expect(gateAxis(w, ring, g)).toBeGreaterThan(0);
        const gx = g % n;
        const gy = (g - gx) / n;
        expect(gx === 45 || gy === 45).toBe(true);
        directions.add(gx === 45 ? (gy < 45 ? 'N' : 'S') : gx < 45 ? 'W' : 'E');
      }
      expect(directions.size).toBe(gates.length);
      expect(kd.plan.filter((p) => p.t === B.GATE).length).toBe(gates.length);
    }
  });

  it('stay a single gate for a village', () => {
    const w = flat();
    const kd = settlement(false, 80);
    planPalisade(w, kd);
    expect((kd.gates as number[]).length).toBe(1);
    expect(kd.plan.filter((p) => p.t === B.GATE).length).toBe(1);
  });
});
