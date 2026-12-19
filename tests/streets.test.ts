import { describe, it, expect } from 'vitest';
import { T, R, B, KIND, TILE, CHUNK } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World, Kingdom } from '../src/sim/world';
import { step, applyBrush } from '../src/sim/step';
import { streetPlan, streetReach, isStreetTile, isAlley, STREET_RADIUS } from '../src/sim/layout';
import { layStreets, layRoad, ROAD, STREET_WOOD_RESERVE } from '../src/sim/roads';
import { paintRoads } from '../src/render/art/roads';
import { PX } from '../src/render/art/terrain';

function flat(size: number, trees: boolean): World {
  const n = size * size;
  const res = new Uint8Array(n);
  if (trees) for (let i = 0; i < n; i++) if ((Math.imul(i, 2654435761) >>> 0) % 100 < 15) res[i] = R.TREE;
  return emptyWorld(6, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function village(w: World, cx: number = 40, cy: number = 40): Kingdom {
  w.owner.fill(0);
  return { id: 0, cx, cy, houses: 5, wood: 1000, stone: 1000, stageDone: 0, ring: [], gate: -1 } as unknown as Kingdom;
}

describe('village streets', () => {
  it('plans the avenues first, from the center out, then the cross streets', () => {
    const kd = { cx: 40, cy: 40 } as Kingdom;
    const avenues = streetPlan(kd, false);
    expect(avenues.length).toBe(4 * STREET_RADIUS);
    expect(avenues.slice(0, 4).map((p) => [p[0], p[1]])).toEqual([[41, 40], [39, 40], [40, 41], [40, 39]]);
    const all = streetPlan(kd, true);
    expect(all.length).toBeGreaterThan(avenues.length);
    for (const p of all) {
      expect(isStreetTile(kd, p[0], p[1])).toBe(true);
      expect(isAlley(kd, p[0], p[1])).toBe(true);
    }
    expect(isStreetTile(kd, 41, 41)).toBe(false);
    expect(isStreetTile(kd, 40 + STREET_RADIUS + 3, 40)).toBe(false);
  });

  it('reach out to three tiles beyond the outermost wall, but never more than 26', () => {
    expect(streetReach({ radii: null } as unknown as Kingdom)).toBe(STREET_RADIUS);
    expect(streetReach({ radii: new Array(48).fill(9) } as unknown as Kingdom)).toBe(STREET_RADIUS);
    expect(streetReach({ radii: new Array(48).fill(20) } as unknown as Kingdom)).toBe(23);
    expect(streetReach({ radii: new Array(48).fill(40) } as unknown as Kingdom)).toBe(26);
    const kd = { cx: 40, cy: 40, radii: new Array(48).fill(20) } as unknown as Kingdom;
    expect(streetPlan(kd, false).length).toBe(4 * 23);
  });

  it('lays one tile of dirt road a second at the cost of wood, keeps a reserve, and paves with stone once the castle is stone', () => {
    const w = flat(80, false);
    const kd = village(w);
    kd.wood = STREET_WOOD_RESERVE - 1;
    layStreets(w, kd);
    expect(w.road.every((v) => v === 0)).toBe(true);
    kd.wood = 1000;
    layStreets(w, kd);
    expect(w.road[40 * 80 + 41]).toBe(ROAD.DIRT);
    expect(kd.wood).toBeLessThan(1000);
    for (let i = 0; i < 400; i++) layStreets(w, kd);
    const n = w.size;
    for (let d = 1; d <= STREET_RADIUS; d++) {
      expect(w.road[40 * n + 40 + d]).toBe(ROAD.DIRT);
      expect(w.road[40 * n + 40 - d]).toBe(ROAD.DIRT);
      expect(w.road[(40 + d) * n + 40]).toBe(ROAD.DIRT);
      expect(w.road[(40 - d) * n + 40]).toBe(ROAD.DIRT);
    }
    // a cross street too, since the village has five houses
    expect(w.road[(40 + 6) * n + 40 + 3]).toBe(ROAD.DIRT);
    // no stone before the stone castle
    expect(w.road.some((v) => v === ROAD.STONE)).toBe(false);
    kd.stageDone = 2;
    for (let i = 0; i < 400; i++) layStreets(w, kd);
    expect(w.road[40 * n + 41]).toBe(ROAD.STONE);
    expect(w.road.some((v) => v === ROAD.DIRT)).toBe(false);
  });

  it('does not lay roads on other land, under buildings, beyond a wall, or before the second house', () => {
    const w = flat(80, false);
    const kd = village(w);
    w.owner[40 * 80 + 45] = 1;
    w.bld[40 * 80 + 44] = B.WALL;
    kd.houses = 1;
    for (let i = 0; i < 20; i++) layStreets(w, kd);
    expect(w.road.every((v) => v === 0)).toBe(true);
    kd.houses = 5;
    for (let i = 0; i < 400; i++) layStreets(w, kd);
    expect(w.road[40 * 80 + 45]).toBe(ROAD.NONE);
    expect(w.road[40 * 80 + 44]).toBe(ROAD.NONE);
    expect(w.road[40 * 80 + 43]).toBe(ROAD.DIRT);
    // the wall stops the whole east arm, not just the tile of the wall
    w.owner[40 * 80 + 45] = 0;
    for (let i = 0; i < 50; i++) layStreets(w, kd);
    expect(w.road[40 * 80 + 46]).toBe(ROAD.NONE);
    // the other arms go on to the end
    expect(w.road[40 * 80 + 40 - STREET_RADIUS]).toBe(ROAD.DIRT);
  });

  it('takes up a road that lies outside a wall that was planned afterwards, but lets the street through the gate go on', () => {
    const w = flat(80, false);
    const kd = village(w);
    for (let d = 1; d <= STREET_RADIUS; d++) {
      layRoad(w, 40 * 80 + 40 + d, ROAD.DIRT);
      layRoad(w, (40 + d) * 80 + 40, ROAD.DIRT);
    }
    // a wall ring through (47, 40) and through (40, 47), which is the gate
    kd.ring = [40 * 80 + 47, 47 * 80 + 40];
    kd.gate = 47 * 80 + 40;
    w.bld[47 * 80 + 40] = B.GATE;
    layStreets(w, kd);
    expect(w.road[40 * 80 + 48]).toBe(ROAD.NONE);
    expect(w.road[40 * 80 + 46]).toBe(ROAD.DIRT);
    expect(w.road[(40 + 8) * 80 + 40]).toBe(ROAD.DIRT);
    expect(w.road[(40 + STREET_RADIUS) * 80 + 40]).toBe(ROAD.DIRT);
  });

  it('run out through the gates of the inner and the outer wall, and stop at a wall that has no gate', () => {
    const w = flat(120, false);
    const kd = village(w, 60, 60);
    kd.radii = new Array(48).fill(20);
    // inner wall at 10 tiles with its gate on the east avenue and a wall on the north avenue; outer wall at 18 with its gate on the east avenue
    w.bld[60 * 120 + 70] = B.GATE;
    w.bld[50 * 120 + 60] = B.WALL;
    w.bld[60 * 120 + 78] = B.GATE;
    kd.ring = [60 * 120 + 78, 42 * 120 + 60];
    kd.gate = 60 * 120 + 78;
    kd.gates = [60 * 120 + 78];
    for (let i = 0; i < 1200; i++) layStreets(w, kd);
    // east: through both gates and out to the reach (23 tiles)
    expect(w.road[60 * 120 + 69]).toBe(ROAD.DIRT);
    expect(w.road[60 * 120 + 71]).toBe(ROAD.DIRT);
    expect(w.road[60 * 120 + 77]).toBe(ROAD.DIRT);
    expect(w.road[60 * 120 + 79]).toBe(ROAD.DIRT);
    expect(w.road[60 * 120 + 60 + 23]).toBe(ROAD.DIRT);
    // north: stopped by the wall, nothing beyond it
    expect(w.road[51 * 120 + 60]).toBe(ROAD.DIRT);
    expect(w.road[49 * 120 + 60]).toBe(ROAD.NONE);
    expect(w.road[40 * 120 + 60]).toBe(ROAD.NONE);
  });

  it('are laid by a growing village on its alleys only, never under a house', () => {
    const w = flat(80, true);
    applyBrush(w, { kind: 'spawn', unit: KIND.HUMAN }, 40.5, 40.5, 3);
    for (let t = 0; t < 12000; t++) {
      step(w);
      // this village founds no daughters: the road to a daughter village runs where the people walk, not along the alleys (see linkroads.test.ts)
      if (w.kingdoms[0]) w.kingdoms[0].expandAt = 1e9;
    }
    const kd = w.kingdoms[0];
    expect(w.kingdoms.length).toBe(1);
    const n = w.size;
    let roads = 0;
    for (let i = 0; i < w.road.length; i++) {
      if (w.road[i] === 0) continue;
      roads++;
      const x = i % n;
      const y = (i - x) / n;
      expect(isAlley(kd, x, y)).toBe(true);
      expect(w.bld[i] === B.HOUSE).toBe(false);
      expect(w.owner[i]).toBe(kd.id);
    }
    expect(roads).toBeGreaterThanOrEqual(1);
  }, 120000);

  it('are not painted on water', () => {
    const n = CHUNK;
    const t = { size: n, type: new Uint8Array(n * n).fill(T.GRASS), res: new Uint8Array(n * n), bld: new Uint8Array(n * n), bvar: new Uint8Array(n * n), owner: new Int16Array(n * n).fill(-1), road: new Uint8Array(n * n) };
    t.road[3 * n + 3] = ROAD.DIRT;
    t.type[3 * n + 3] = T.OCEAN;
    const out = new Uint32Array(PX * PX).fill(7);
    paintRoads(out, t, 0, 0);
    expect(out[(3 * TILE + TILE / 2) * PX + 3 * TILE + TILE / 2]).toBe(7);
  });
});
