import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { layLinkRoads } from '../src/sim/linkroads';
import { ROAD } from '../src/sim/roads';

function world(): World {
  const size = 140;
  const n = size * size;
  return emptyWorld(4, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('the road between villages', () => {
  it('joins a daughter village to the village that founded it, at the cost of wood', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 72, 70);
    b.kingdomId = a.id;
    b.parent = a.id;
    a.houses = 3;
    b.houses = 2;
    a.wood = 500;
    b.wood = 500;
    for (let i = 0; i < 60; i++) layLinkRoads(w);
    for (let x = 30; x <= 72; x++) expect(w.road[71 * w.size + x]).toBe(ROAD.DIRT);
    expect(a.wood + b.wood).toBeLessThan(1000);
  });

  it('waits for the first house of the daughter village, and does not join villages that are not of one kingdom', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 72, 70);
    const c = createKingdom(w, KIND.HUMAN, 30, 20);
    b.kingdomId = a.id;
    b.parent = a.id;
    c.parent = a.id;
    a.wood = 500;
    b.wood = 500;
    c.wood = 500;
    a.houses = 3;
    b.houses = 0;
    c.houses = 3;
    for (let i = 0; i < 30; i++) layLinkRoads(w);
    expect(w.road.every((v) => v === ROAD.NONE)).toBe(true);
  });
});
