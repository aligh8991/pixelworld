import { describe, it, expect } from 'vitest';
import { T, KIND, ST } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { layRoad, ROAD } from '../src/sim/roads';
import { roadWalk } from '../src/sim/roadwalk';
import { applyBrush } from '../src/sim/step';
import { findPath } from '../src/sim/pathfind';

function flat(): World {
  const size = 40;
  const n = size * size;
  return emptyWorld(8, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

// a person walking east along row 10 from x = 10.5, standing on the tile (10, 10)
function walker(w: World): number {
  const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
  const path = new Int32Array(10);
  for (let k = 0; k < 10; k++) path[k] = 10 * w.size + 11 + k;
  w.units.path[i] = path;
  w.units.pathI[i] = 0;
  w.units.state[i] = ST.WALK;
  w.units.moving[i] = 1;
  return i;
}

describe('walking on roads', () => {
  it('carries a walker further on a road, and further still on stone', () => {
    const off = flat();
    const dirt = flat();
    const stone = flat();
    layRoad(dirt, 10 * 40 + 10, ROAD.DIRT);
    layRoad(stone, 10 * 40 + 10, ROAD.STONE);
    const a = walker(off);
    const b = walker(dirt);
    const c = walker(stone);
    roadWalk(off);
    roadWalk(dirt);
    roadWalk(stone);
    expect(off.units.x[a]).toBeCloseTo(10.5, 5);
    expect(dirt.units.x[b]).toBeGreaterThan(10.5);
    expect(stone.units.x[c]).toBeGreaterThan(dirt.units.x[b]);
    expect(stone.units.y[c]).toBeCloseTo(10.5, 5);
  });

  it('leaves people who are standing or working alone', () => {
    const w = flat();
    layRoad(w, 10 * 40 + 10, ROAD.DIRT);
    const i = walker(w);
    w.units.state[i] = ST.WORK;
    roadWalk(w);
    expect(w.units.x[i]).toBeCloseTo(10.5, 5);
  });

  it('clears a road when the ground under it becomes water, and finds paths over roads', () => {
    const w = flat();
    for (let x = 5; x < 30; x++) layRoad(w, 10 * 40 + x, ROAD.DIRT);
    expect(w.road[10 * 40 + 12]).toBe(ROAD.DIRT);
    const path = findPath(w, 5, 10, 29, 10, false, 3000);
    expect(path).not.toBeNull();
    expect((path as Int32Array).length).toBe(24);
    applyBrush(w, { kind: 'terrain', terrain: T.OCEAN }, 12.5, 10.5, 1);
    expect(w.road[10 * 40 + 12]).toBe(ROAD.NONE);
  });
});
