import { describe, it, expect } from 'vitest';
import { T, B, KIND } from '../src/shared/constants';
import type { World } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { layLinkRoads, roadPath, linkEnd, roughness } from '../src/sim/linkroads';
import { ROAD } from '../src/sim/roads';
import { flatWorld } from './helpers';

function world(): World {
  return flatWorld(140, 4);
}

// whether the road tiles join side by side from one tile to another
function joined(w: World, from: number, to: number): boolean {
  const n = w.size;
  const seen = new Set<number>([from]);
  const queue = [from];
  while (queue.length > 0) {
    const c = queue.pop() as number;
    if (c === to) return true;
    const x = c % n;
    const near = [x + 1 < n ? c + 1 : -1, x > 0 ? c - 1 : -1, c + n, c - n];
    for (const o of near) {
      if (o < 0 || o >= n * n || seen.has(o) || w.road[o] === ROAD.NONE) continue;
      seen.add(o);
      queue.push(o);
    }
  }
  return false;
}

function pair(w: World, ax: number, ay: number, bx: number, by: number) {
  const a = createKingdom(w, KIND.HUMAN, ax, ay);
  const b = createKingdom(w, KIND.HUMAN, bx, by);
  b.kingdomId = a.id;
  b.parent = a.id;
  a.houses = 3;
  b.houses = 2;
  a.wood = 500;
  b.wood = 500;
  return { a, b };
}

describe('the road between villages', () => {
  it('has soft noise for the lie of the land, always the same for the same world', () => {
    let lo = 1;
    let hi = 0;
    for (let y = 0; y < 60; y++) {
      for (let x = 0; x < 60; x++) {
        const v = roughness(x, y, 4);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
        expect(roughness(x, y, 4)).toBe(v);
        // soft: a step of one tile changes it only a little
        expect(Math.abs(roughness(x + 1, y, 4) - v)).toBeLessThan(0.35);
      }
    }
    expect(hi - lo).toBeGreaterThan(0.4);
  });

  it('joins a daughter village to the village that founded it, end of avenue to end of avenue, at the cost of wood', () => {
    const w = world();
    const { a, b } = pair(w, 30, 70, 72, 70);
    for (let i = 0; i < 120; i++) layLinkRoads(w);
    expect(joined(w, linkEnd(w, a, b), linkEnd(w, b, a))).toBe(true);
    expect(a.wood + b.wood).toBeLessThan(1000);
  });

  it('lays a road that joins side by side, also where the villages lie on a slant', () => {
    const w = world();
    const { a, b } = pair(w, 30, 40, 90, 100);
    for (let i = 0; i < 300; i++) layLinkRoads(w);
    const start = linkEnd(w, a, b);
    const goal = linkEnd(w, b, a);
    expect(start).toBeGreaterThan(0);
    expect(goal).toBeGreaterThan(0);
    expect(joined(w, start, goal)).toBe(true);
    // every road tile has a neighbour at one of the four sides, so none touches at a corner only
    const n = w.size;
    for (let i = n; i < w.road.length - n; i++) {
      if (w.road[i] === ROAD.NONE) continue;
      const x = i % n;
      const side = (x + 1 < n && w.road[i + 1] !== 0) || (x > 0 && w.road[i - 1] !== 0) || w.road[i + n] !== 0 || w.road[i - n] !== 0;
      expect(side).toBe(true);
    }
  });

  it('leaves a walled village by its gate, and goes round a wall instead of through it', () => {
    const w = world();
    const { a, b } = pair(w, 30, 70, 90, 70);
    const n = w.size;
    // a wall along x = 40 from y = 56 to y = 84, with its gate at y = 76, not on the line between the villages
    for (let y = 56; y <= 84; y++) w.bld[y * n + 40] = y === 76 ? B.GATE : B.WALL;
    a.gate = 76 * n + 40;
    a.gates = [76 * n + 40];
    expect(linkEnd(w, a, b)).toBe(76 * n + 40);
    for (let i = 0; i < 400; i++) layLinkRoads(w);
    expect(joined(w, 76 * n + 41, linkEnd(w, b, a))).toBe(true);
    for (let y = 56; y <= 84; y++) expect(w.road[y * n + 40]).toBe(ROAD.NONE);
  });

  it('carries the road from a gate that is off the avenue in to the avenue', () => {
    const w = world();
    const { a, b } = pair(w, 30, 70, 90, 70);
    const n = w.size;
    for (let y = 56; y <= 84; y++) w.bld[y * n + 40] = y === 76 ? B.GATE : B.WALL;
    a.gate = 76 * n + 40;
    a.gates = [76 * n + 40];
    for (let i = 0; i < 400; i++) layLinkRoads(w);
    // the avenue of the village, three steps east of its center, is joined to the tile just inside the gate
    expect(joined(w, 70 * n + 33, 76 * n + 39)).toBe(true);
  });

  it('works the road out again at once when something is built on the way', () => {
    const w = world();
    const { a, b } = pair(w, 30, 70, 72, 70);
    const n = w.size;
    for (let i = 0; i < 6; i++) layLinkRoads(w);
    // a field across the way, on a tile that has no road yet
    const start = linkEnd(w, a, b);
    let blocked = -1;
    for (let x = start % n + 4; x < 70; x++) {
      const idx = 70 * n + x;
      if (w.road[idx] === ROAD.NONE) {
        blocked = idx;
        break;
      }
    }
    expect(blocked).toBeGreaterThan(0);
    w.bld[blocked] = B.HOUSE;
    for (let i = 0; i < 200; i++) layLinkRoads(w);
    expect(w.road[blocked]).toBe(ROAD.NONE);
    expect(joined(w, linkEnd(w, a, b), linkEnd(w, b, a))).toBe(true);
  });

  it('finds no way over water, and prefers the road that is there already', () => {
    const w = world();
    const n = w.size;
    for (let y = 0; y < n; y++) w.type[y * n + 60] = T.OCEAN;
    expect(roadPath(w, 70 * n + 30, 70 * n + 90, 0)).toBeNull();
    const w2 = world();
    const first = roadPath(w2, 70 * n + 30, 70 * n + 50, 0) as Int32Array;
    expect(first.length).toBeGreaterThanOrEqual(21);
    expect(first.length).toBeLessThan(45);
    // an old road a few tiles off the line: the new road runs along it
    for (let x = 30; x <= 50; x++) w2.road[72 * n + x] = ROAD.DIRT;
    const second = roadPath(w2, 70 * n + 30, 70 * n + 50, 0) as Int32Array;
    let on = 0;
    for (const t of second) if (w2.road[t] !== ROAD.NONE) on++;
    expect(on).toBeGreaterThan(10);
  });

  it('waits for the first house of the daughter village, and does not join villages that are not of one kingdom', () => {
    const w = world();
    const { a, b } = pair(w, 30, 70, 72, 70);
    const c = createKingdom(w, KIND.HUMAN, 30, 20);
    c.parent = a.id;
    c.wood = 500;
    c.houses = 3;
    b.houses = 0;
    for (let i = 0; i < 30; i++) layLinkRoads(w);
    expect(w.road.every((v) => v === ROAD.NONE)).toBe(true);
  });
});
