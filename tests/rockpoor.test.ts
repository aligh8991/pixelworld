import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { updateIndustry, rockPoor, GEM_SALE } from '../src/sim/industry';

// a kingdom with four grown-ups and a finished market; a pending well keeps it from planning more buildings.
// With hills true there is rock near it, otherwise the land is bare grass.
function setup(ore: { gold?: number; gems?: number }, hills: boolean): { w: World; kd: any } {
  const size = 64;
  const n = size * size;
  const w = emptyWorld(1, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
  if (hills) for (let k = 0; k < 9; k++) w.type[34 * size + 34 + k] = T.HILLS;
  const plan: any[] = [{ t: BX.WELL, v: 0, x: 50, y: 50, w: 1, s: 1, work: 3, st: 0, stage: 0, gen: true }];
  plan.push({ t: BX.MARKET, v: 0, x: 10, y: 10, w: 1, s: 1, work: 3, st: 2, stage: 0, gen: true });
  w.bld[10 * size + 10] = BX.MARKET;
  const kd: any = {
    id: 0,
    name: 'Test',
    race: 0,
    color: 0,
    alive: true,
    cx: 30,
    cy: 30,
    food: 0,
    wood: 0,
    stone: 0,
    iron: 0,
    gold: ore.gold,
    gems: ore.gems,
    stage: 0,
    stageDone: 0,
    popularity: 50,
    plan,
    radii: null,
    ring: [],
    gate: -1,
    workers: [0, 0, 0, 0, 0, 0],
    score: [0, 0, 0, 0, 0, 0],
    pop: 50,
    housing: 50,
    houses: 0,
    farms: 0,
  };
  w.kingdoms.push(kd);
  for (let i = 0; i < 4; i++) spawnUnit(w, KIND.HUMAN, 30.5 + i, 30.5, 0, 20);
  return { w, kd };
}

describe('a village with no rock near it', () => {
  it('is told from a village with rock', () => {
    const bare = setup({}, false);
    expect(rockPoor(bare.w, bare.kd)).toBe(true);
    const rocky = setup({}, true);
    expect(rockPoor(rocky.w, rocky.kd)).toBe(false);
  });

  it('gets more stone from its market than a village with rock', () => {
    const bare = setup({}, false);
    updateIndustry(bare.w);
    expect(bare.kd.stone).toBeCloseTo(0.5, 5);
    const rocky = setup({}, true);
    updateIndustry(rocky.w);
    expect(rocky.kd.stone).toBeCloseTo(0.2, 5);
  });

  it('sells its gold down to one piece, where a village with rock keeps five', () => {
    const bare = setup({ gold: 3 }, false);
    updateIndustry(bare.w);
    expect(bare.kd.gold).toBeCloseTo(2, 5);
    const rocky = setup({ gold: 3 }, true);
    updateIndustry(rocky.w);
    expect(rocky.kd.gold).toBe(3);
  });

  it('sells its gems above one piece for stone, where a village with rock keeps them', () => {
    const bare = setup({ gems: 4 }, false);
    updateIndustry(bare.w);
    expect(bare.kd.gems).toBeCloseTo(3, 5);
    expect(bare.kd.stone).toBeGreaterThanOrEqual(GEM_SALE.stone);
    const rocky = setup({ gems: 4 }, true);
    updateIndustry(rocky.w);
    expect(rocky.kd.gems).toBe(4);
  });
});
