import { describe, it, expect } from 'vitest';
import { T, R, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { step, applyBrush } from '../src/sim/step';
import { effectsOf } from '../src/sim/disaster';

function flat(): World {
  const size = 64;
  const n = size * size;
  const res = new Uint8Array(n);
  for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) res[y * size + x] = R.TREE;
  return emptyWorld(1, size, 'continents', new Uint8Array(n).fill(T.GRASS), res, new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

function count(w: World, type: number): number {
  let c = 0;
  for (let i = 0; i < w.type.length; i++) if (w.type[i] === type) c++;
  return c;
}

describe('disasters', () => {
  it('drops a meteor that digs a lava crater and kills what stands in it', () => {
    const w = flat();
    const sheep = spawnUnit(w, KIND.SHEEP, 30.5, 30.5, -1, 5);
    applyBrush(w, { kind: 'disaster', what: 'meteor' }, 30.5, 30.5, 2);
    expect(effectsOf(w).length).toBe(1);
    // the same meteor is not started again while the player keeps dragging over it
    applyBrush(w, { kind: 'disaster', what: 'meteor' }, 31, 30.5, 2);
    expect(effectsOf(w).length).toBe(1);
    for (let t = 0; t < 4; t++) step(w);
    expect(w.units.alive[sheep]).toBe(1);
    expect(count(w, T.LAVA)).toBe(0);
    for (let t = 0; t < 8; t++) step(w);
    expect(w.units.alive[sheep]).toBe(0);
    expect(count(w, T.LAVA)).toBeGreaterThan(0);
    expect(w.res[30 * 64 + 30]).toBe(R.NONE);
    for (let t = 0; t < 40; t++) step(w);
    expect(effectsOf(w).length).toBe(0);
  });

  it('shakes the ground so that hills rise and trees fall', () => {
    const w = flat();
    let treesBefore = 0;
    for (let i = 0; i < w.res.length; i++) if (w.res[i] === R.TREE) treesBefore++;
    applyBrush(w, { kind: 'disaster', what: 'quake' }, 32, 32, 4);
    for (let t = 0; t < 60; t++) step(w);
    let treesAfter = 0;
    for (let i = 0; i < w.res.length; i++) if (w.res[i] === R.TREE) treesAfter++;
    expect(count(w, T.HILLS)).toBeGreaterThan(0);
    expect(treesAfter).toBeLessThan(treesBefore);
    expect(effectsOf(w).length).toBe(0);
  });
});
