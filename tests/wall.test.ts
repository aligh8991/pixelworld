import { describe, it, expect } from 'vitest';
import { T, B } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World, Kingdom } from '../src/sim/world';
import { createRng } from '../src/sim/rng';
import { computeRingRadii, ringTiles, pickGates, gateAxis, wallCorners, rayHit, gatesFor, gatesOf, planPalisade, planOuterWall, RAYS } from '../src/sim/castle';

function flat(): World {
  const size = 90;
  const n = size * size;
  return emptyWorld(2, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function settlement(city: boolean, pop: number): Kingdom {
  return { id: 0, cx: 45, cy: 45, plan: [], pop, city, ring: [], radii: null, gate: -1, stage: 1 } as unknown as Kingdom;
}

// which avenue a gate stands on: E, W, S or N
function side(g: number, n: number): string {
  const gx = g % n;
  const gy = (g - gx) / n;
  return gx === 45 ? (gy < 45 ? 'N' : 'S') : gx < 45 ? 'W' : 'E';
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

  it('crosses each avenue once, in a stretch of at least three tiles, with the gate on one of them', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = flat();
      const cx = 45;
      const cy = 45;
      const rng = createRng(seed);
      const radii = computeRingRadii(w, cx, cy, 12, rng);
      const tiles = ringTiles(w, radii, cx, cy);
      const ring = new Set(tiles);
      const n = w.size;
      // east and west: the wall tile on the avenue has a wall tile above and below it
      for (const s of [1, -1]) {
        const onAvenue = tiles.filter((idx) => (idx - (idx % n)) / n === cy && ((idx % n) - cx) * s > 0);
        expect(onAvenue.length).toBe(1);
        expect(ring.has(onAvenue[0] - n) && ring.has(onAvenue[0] + n)).toBe(true);
      }
      // south and north: the wall tile on the avenue has a wall tile on each side of it
      for (const s of [1, -1]) {
        const onAvenue = tiles.filter((idx) => idx % n === cx && ((idx - cx) / n - cy) * s > 0);
        expect(onAvenue.length).toBe(1);
        expect(ring.has(onAvenue[0] - 1) && ring.has(onAvenue[0] + 1)).toBe(true);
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
  it('are two to four for every wall: two for a village, three from 70 people, three for a city and four for a big city', () => {
    expect(gatesFor(settlement(false, 6))).toBe(2);
    expect(gatesFor(settlement(false, 50))).toBe(2);
    expect(gatesFor(settlement(false, 100))).toBe(3);
    expect(gatesFor(settlement(true, 120))).toBe(3);
    expect(gatesFor(settlement(true, 150))).toBe(4);
    expect(gatesFor(settlement(true, 400))).toBe(4);
  });

  it('stand on different avenues, each on a straight stretch of wall, and are planned as gates', () => {
    for (const kd0 of [settlement(false, 50), settlement(false, 100), settlement(true, 120), settlement(true, 200)]) {
      const w = flat();
      const kd = kd0;
      planPalisade(w, kd);
      const gates = kd.gates as number[];
      expect(gates.length).toBe(gatesFor(kd));
      expect(gates.length).toBeGreaterThanOrEqual(2);
      expect(gates.length).toBeLessThanOrEqual(4);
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
        directions.add(side(g, n));
      }
      expect(directions.size).toBe(gates.length);
      expect(kd.plan.filter((p) => p.t === B.GATE).length).toBe(gates.length);
    }
  });

  it('are on opposite avenues when a wall has two', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const w = flat();
      w.rng = createRng(seed);
      const kd = settlement(false, 30);
      planPalisade(w, kd);
      const dirs = (kd.gates as number[]).map((g) => side(g, w.size)).sort().join('');
      expect(dirs === 'EW' || dirs === 'NS').toBe(true);
    }
  });

  it('of the outer wall stand on the same avenues as the gates of the inner wall', () => {
    for (const kd of [settlement(false, 50), settlement(true, 130)]) {
      const w = flat();
      planPalisade(w, kd);
      const n = w.size;
      const inner = (kd.gates as number[]).map((g) => side(g, n)).sort();
      planOuterWall(w, kd);
      const outer = (kd.gates as number[]).map((g) => side(g, n)).sort();
      expect(outer).toEqual(inner);
      expect(outer.length).toBeGreaterThanOrEqual(2);
      expect(outer.length).toBeLessThanOrEqual(4);
      const ring = new Set(kd.ring);
      for (const g of kd.gates as number[]) expect(gateAxis(w, ring, g)).toBeGreaterThan(0);
    }
  });

  it('count only the main gate when the list of gates is stale', () => {
    const kd = settlement(true, 120);
    kd.gate = 500;
    kd.gates = [900, 901, 902];
    expect(gatesOf(kd)).toEqual([500]);
    kd.gates = [500, 901, 902];
    expect(gatesOf(kd)).toEqual([500, 901, 902]);
  });
});
