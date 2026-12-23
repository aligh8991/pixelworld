import { describe, it, expect } from 'vitest';
import { KIND, ST } from '../src/shared/constants';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { sameKingdom, kingdomOf } from '../src/sim/kingdoms';
import { declareWar, makePeace, conquer, atWar, occupationBonus, updateWar, soldier, warStats } from '../src/sim/war';
import { flatWorld } from './helpers';

// A village that falls in a war is conquered: it joins the kingdom of the winner, and the armies march home when a war is over.

function two() {
  const w = flatWorld(64, 3);
  const a = createKingdom(w, KIND.HUMAN, 10, 10);
  const b = createKingdom(w, KIND.ORC, 50, 50);
  a.food = 100;
  b.food = 100;
  return { w, a, b };
}

describe('conquest', () => {
  it('takes a whole village into the kingdom of the winner, with its colors, a road to its new capital, and a quarter of its stores', () => {
    const { w, a, b } = two();
    expect(declareWar(w, a.id, b.id)).toBe(true);
    const before = warStats.tribute;
    expect(conquer(w, a.id, b.id)).toBe(true);
    expect(sameKingdom(w, a.id, b.id)).toBe(true);
    expect(kingdomOf(w, b.id)).toBe(kingdomOf(w, a.id));
    expect(b.color).toBe(a.color);
    expect(b.parent).toBe(a.id);
    expect(atWar(a.id, b.id)).toBe(false);
    expect(a.food).toBeCloseTo(125, 5);
    expect(b.food).toBeCloseTo(75, 5);
    expect(warStats.tribute).toBe(before + 1);
    // it is held down for ten minutes, and then it is not
    expect(occupationBonus(w, b.id)).toBeGreaterThan(0);
    w.tick += 7000;
    expect(occupationBonus(w, b.id)).toBe(0);
    // a village cannot conquer a village of its own kingdom
    expect(conquer(w, a.id, b.id)).toBe(false);
  });

  it('ends the wars that a conquered village had with villages of its new kingdom', () => {
    const { w, a, b } = two();
    const c = createKingdom(w, KIND.HUMAN, 10, 40);
    c.kingdomId = a.id;
    c.parent = a.id;
    expect(declareWar(w, b.id, c.id)).toBe(true);
    expect(atWar(b.id, c.id)).toBe(true);
    conquer(w, a.id, b.id);
    updateWar(w);
    expect(atWar(b.id, c.id)).toBe(false);
  });

  it('sends the soldiers who are far from home back when the war is over', () => {
    const { w, a, b } = two();
    // the war records are claimed by the world at the first war call, and that clears the soldiers: so the war is declared first
    expect(declareWar(w, a.id, b.id)).toBe(true);
    const s = spawnUnit(w, KIND.HUMAN, 40.5, 40.5, a.id, 20);
    soldier[s] = 1;
    expect(makePeace(w, a.id, b.id)).toBe(true);
    expect(w.units.state[s]).toBe(ST.WALK);
    const path = w.units.path[s];
    expect(path).not.toBeNull();
    expect(path ? path.length : 0).toBeGreaterThan(10);
    soldier[s] = 0;
  });
});
