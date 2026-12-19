import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import type { World } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit, killUnit } from '../src/sim/units';
import { updateCulture, motherOf, fatherOf, parentsOf, childrenOf, importFamilies } from '../src/sim/culture';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';
import { flatWorld } from './helpers';

interface Home {
  w: World;
  kingdom: number;
  father: number;
  mother: number;
  baby: number;
}

// a village with a father, a mother who has just given birth, and their baby, whose parents are found by updateCulture
function home(): Home {
  const w = flatWorld(100, 5);
  const a = createKingdom(w, KIND.HUMAN, 40, 50);
  const u = w.units;
  const father = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 70);
  const mother = spawnUnit(w, KIND.HUMAN, 41.5, 50.5, a.id, 45);
  u.sex[father] = 0;
  u.sex[mother] = 1;
  u.ty[mother] = 60;
  const baby = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 1.0);
  updateCulture(w);
  return { w, kingdom: a.id, father, mother, baby };
}

describe('who was born to whom', () => {
  it('is kept by person number, so a place that is used again is not taken for a parent', () => {
    const h = home();
    const w = h.w;
    const u = w.units;
    expect(motherOf(w, h.baby)).toBe(h.mother);
    expect(fatherOf(w, h.baby)).toBe(h.father);
    const fatherPid = u.pid[h.father];
    killUnit(w, h.father, 'old age');
    // somebody much older takes the place of the father in the list
    const stranger = spawnUnit(w, KIND.HUMAN, 46.5, 50.5, h.kingdom, 90);
    expect(stranger).toBe(h.father);
    updateCulture(w);
    expect(fatherOf(w, h.baby)).toBe(-1);
    expect(parentsOf(w, u.pid[h.baby])).toContain(fatherPid);
    expect(parentsOf(w, u.pid[h.baby])).not.toContain(u.pid[stranger]);
    expect(childrenOf(w, stranger)).toBe(0);
    expect(childrenOf(w, h.mother)).toBe(1);
  });

  it('stays for the dead for as long as someone alive needs it, and is let go of after that', () => {
    const h = home();
    const w = h.w;
    const babyPid = w.units.pid[h.baby];
    killUnit(w, h.father, 'old age');
    killUnit(w, h.mother, 'old age');
    w.tick = 1200;
    updateCulture(w);
    expect(parentsOf(w, babyPid).length).toBe(2);
    killUnit(w, h.baby, 'old age');
    w.tick = 2400;
    updateCulture(w);
    expect(parentsOf(w, babyPid).length).toBe(0);
  });

  it('is saved with the world, also the parents who have died', () => {
    const h = home();
    const w = h.w;
    const babyPid = w.units.pid[h.baby];
    const fatherPid = w.units.pid[h.father];
    killUnit(w, h.father, 'old age');
    const back = deserializeWorld(serializeWorld(w));
    expect(motherOf(back, h.baby)).toBe(h.mother);
    expect(fatherOf(back, h.baby)).toBe(-1);
    expect(parentsOf(back, babyPid)).toEqual(parentsOf(w, babyPid));
    expect(parentsOf(back, babyPid)).toContain(fatherPid);
  });

  it('is taken from the old list of a save from before person numbers, keeping only the parents who are alive and older', () => {
    const h = home();
    const w = h.w;
    // [place, mother's place, father's place, tick of birth, clan]: the father is not in the list, so he stays unknown
    importFamilies(w, [
      [h.mother, -1, -1, 1, 2],
      [h.baby, h.mother, h.father, 100, 3],
    ]);
    expect(motherOf(w, h.baby)).toBe(h.mother);
    expect(fatherOf(w, h.baby)).toBe(-1);
    // a parent born after the child is not a parent
    importFamilies(w, [
      [h.mother, -1, -1, 500, 2],
      [h.baby, h.mother, -1, 100, 3],
    ]);
    expect(motherOf(w, h.baby)).toBe(-1);
  });
});
