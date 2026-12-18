import { describe, it, expect } from 'vitest';
import { T, R, B } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { layRoad, removeRoad, ROAD } from '../src/sim/roads';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';

function flat(): World {
  const size = 32;
  const n = size * size;
  const type = new Uint8Array(n).fill(T.GRASS);
  type[5 * size + 5] = T.OCEAN;
  return emptyWorld(4, size, 'continents', type, new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('roads', () => {
  it('are laid on open ground, can be made better but never worse, and cover trees', () => {
    const w = flat();
    const n = w.size;
    expect(layRoad(w, 10 * n + 10, ROAD.DIRT)).toBe(true);
    expect(w.road[10 * n + 10]).toBe(ROAD.DIRT);
    expect(w.dirty).toContain(10 * n + 10);
    expect(layRoad(w, 10 * n + 10, ROAD.DIRT)).toBe(false);
    expect(layRoad(w, 10 * n + 10, ROAD.STONE)).toBe(true);
    expect(layRoad(w, 10 * n + 10, ROAD.DIRT)).toBe(false);
    expect(w.road[10 * n + 10]).toBe(ROAD.STONE);
    // not on water, not under a building, not outside the map
    expect(layRoad(w, 5 * n + 5, ROAD.DIRT)).toBe(false);
    w.bld[12 * n + 12] = B.HOUSE;
    expect(layRoad(w, 12 * n + 12, ROAD.DIRT)).toBe(false);
    expect(layRoad(w, -1, ROAD.DIRT)).toBe(false);
    expect(layRoad(w, n * n, ROAD.DIRT)).toBe(false);
    // a tree makes way
    w.res[14 * n + 14] = R.TREE;
    expect(layRoad(w, 14 * n + 14, ROAD.DIRT)).toBe(true);
    expect(w.res[14 * n + 14]).toBe(R.NONE);
    removeRoad(w, 14 * n + 14);
    expect(w.road[14 * n + 14]).toBe(ROAD.NONE);
  });

  it('are saved and loaded with the world, and an older save has none', () => {
    const w = flat();
    const n = w.size;
    layRoad(w, 3 * n + 3, ROAD.DIRT);
    layRoad(w, 3 * n + 4, ROAD.STONE);
    layRoad(w, 20 * n + 7, ROAD.DIRT);
    const save = serializeWorld(w);
    const extras = save.extras as Record<string, any>;
    const back = deserializeWorld(save);
    expect(Array.from(back.road)).toEqual(Array.from(w.road));
    expect(back.road[3 * n + 4]).toBe(ROAD.STONE);
    // the roads go into the save as plain numbers, so they survive being written as text
    expect(JSON.parse(JSON.stringify(extras.roads))).toEqual([3 * n + 3, ROAD.DIRT, 3 * n + 4, ROAD.STONE, 20 * n + 7, ROAD.DIRT]);
    delete extras.roads;
    const old = deserializeWorld(save);
    expect(old.road.every((v) => v === 0)).toBe(true);
  });
});
