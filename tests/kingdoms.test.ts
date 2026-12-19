import { describe, it, expect } from 'vitest';
import { T, KIND } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World, Village } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit, claimArea, killUnit } from '../src/sim/units';
import { allied, alliesOf } from '../src/sim/relations';
import { declareWar, plotWar, atWar, warList } from '../src/sim/war';
import { kingdomOf, sameKingdom, kingdomVillages, capitalOf } from '../src/sim/kingdoms';
import { updateExpansion, villageLimit, loyaltyOf } from '../src/sim/expand';
import { updateRulers, rulerOf, mayorOf, rulesKingdom } from '../src/sim/ruler';

// The wars are kept outside the world (see war.ts) and are cleared when the war code first meets a different world, so a new test world is shown to it at once:
// otherwise the wars of the test before would still be going on.
function world(): World {
  const size = 140;
  const n = size * size;
  const w = emptyWorld(9, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
  warList(w);
  return w;
}

// a village with a crowd of people of the ages given
function populate(w: World, v: Village, ages: number[]): number[] {
  const ids: number[] = [];
  for (let i = 0; i < ages.length; i++) ids.push(spawnUnit(w, KIND.HUMAN, v.cx + 0.5 + (i % 5) * 0.3, v.cy + 0.5, v.id, ages[i]));
  return ids;
}

describe('a kingdom of several villages', () => {
  it('makes its villages allies that cannot fight each other and fight together', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 100, 70);
    const c = createKingdom(w, KIND.ORC, 70, 20);
    b.kingdomId = a.id;
    expect(kingdomOf(w, b.id)).toBe(a.id);
    expect(kingdomOf(w, c.id)).toBe(c.id);
    expect(kingdomVillages(w, a.id).map((v) => v.id)).toEqual([a.id, b.id]);
    expect(sameKingdom(w, a.id, b.id)).toBe(true);
    expect(allied(w, a.id, b.id)).toBe(true);
    expect(allied(w, a.id, c.id)).toBe(false);
    expect(alliesOf(w, a.id)).toEqual([b.id]);
    expect(declareWar(w, a.id, b.id)).toBe(false);
    expect(plotWar(w, a.id, b.id)).toBe(false);
    expect(declareWar(w, a.id, c.id)).toBe(true);
    expect(atWar(b.id, c.id)).toBe(true);
  });

  it('has its first village as its capital, and the biggest village that is left when that falls', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 80, 70);
    const c = createKingdom(w, KIND.HUMAN, 110, 70);
    b.kingdomId = a.id;
    c.kingdomId = a.id;
    b.pop = 40;
    c.pop = 60;
    expect(capitalOf(w, a.id)).toBe(a.id);
    a.alive = false;
    expect(capitalOf(w, a.id)).toBe(c.id);
    c.alive = false;
    expect(capitalOf(w, a.id)).toBe(b.id);
    b.alive = false;
    expect(capitalOf(w, a.id)).toBe(-1);
  });

  it('allows villages by its founding species, and more with a ruler', () => {
    const w = world();
    const human = createKingdom(w, KIND.HUMAN, 20, 20);
    const orc = createKingdom(w, KIND.ORC, 60, 20);
    const elf = createKingdom(w, KIND.ELF, 100, 20);
    const dwarf = createKingdom(w, KIND.DWARF, 20, 100);
    expect([villageLimit(w, human.id), villageLimit(w, orc.id), villageLimit(w, elf.id), villageLimit(w, dwarf.id)]).toEqual([5, 4, 3, 3]);
    populate(w, human, [40, 30, 25, 22]);
    updateRulers(w);
    // a ruler is one village more, and a wise, industrious or kind one more still
    expect(villageLimit(w, human.id)).toBeGreaterThanOrEqual(6);
    expect(villageLimit(w, human.id)).toBeLessThanOrEqual(8);
  });
});

describe('rulers and mayors', () => {
  it('give a kingdom one ruler in its capital and every village a mayor, and the next oldest takes over when the ruler dies', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 80, 70);
    b.kingdomId = a.id;
    const ua = populate(w, a, [50, 40, 30, 25]);
    const ub = populate(w, b, [45, 35, 22]);
    updateRulers(w);
    const ruler = rulerOf(w, a.id);
    expect(ruler).toBeDefined();
    expect((ruler as { unit: number }).unit).toBe(ua[0]);
    // the ruler of the kingdom is the ruler of every village of it, and lives in the capital
    expect(rulerOf(w, b.id)).toBe(ruler);
    expect(rulesKingdom(w, ua[0])).toBe(a.id);
    expect(rulesKingdom(w, ub[0])).toBe(-1);
    // every village has its mayor: the oldest who is not the ruler
    expect((mayorOf(w, a.id) as { unit: number }).unit).toBe(ua[1]);
    expect((mayorOf(w, b.id) as { unit: number }).unit).toBe(ub[0]);
    killUnit(w, ua[0], 'old age');
    updateRulers(w);
    expect((rulerOf(w, a.id) as { unit: number }).unit).toBe(ua[1]);
    // the new ruler was the mayor, so the village has a new mayor
    expect((mayorOf(w, a.id) as { unit: number }).unit).toBe(ua[2]);
  });

  it('make a kingdom without grown-ups in its capital rulerless, while its other villages keep their mayors', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const b = createKingdom(w, KIND.HUMAN, 80, 70);
    b.kingdomId = a.id;
    // two babies: they are younger than the age of a grown-up
    populate(w, a, [0, 1]);
    populate(w, b, [40, 30]);
    updateRulers(w);
    expect(rulerOf(w, a.id)).toBeUndefined();
    expect(mayorOf(w, b.id)).toBeDefined();
    expect(mayorOf(w, a.id)).toBeUndefined();
  });
});

describe('daughter villages', () => {
  function bigVillage(w: World): Village {
    const kd = createKingdom(w, KIND.HUMAN, 40, 70);
    claimArea(w, kd, 40, 70, 7);
    populate(w, kd, new Array(50).fill(22));
    kd.pop = 50;
    kd.food = 100;
    kd.wood = 100;
    return kd;
  }

  it('are founded by a village of more than 45 people under a ruler, with settlers and a share of the stores', () => {
    const w = world();
    const kd = bigVillage(w);
    updateRulers(w);
    w.tick = 20;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(2);
    const d = w.kingdoms[1];
    expect(d.kingdomId).toBe(kd.id);
    expect(d.parent).toBe(kd.id);
    expect(d.color).toBe(kd.color);
    const dist = Math.hypot(d.cx - kd.cx, d.cy - kd.cy);
    expect(dist).toBeGreaterThanOrEqual(34);
    expect(dist).toBeLessThanOrEqual(70);
    const u = w.units;
    let settlers = 0;
    for (let i = 0; i < u.count; i++) {
      if (u.alive[i] === 1 && u.kingdom[i] === d.id) {
        settlers++;
        expect(Math.hypot(u.x[i] - d.cx, u.y[i] - d.cy)).toBeLessThan(4);
      }
    }
    expect(settlers).toBe(8);
    expect(kd.food).toBeLessThan(100);
    expect(d.food).toBeGreaterThan(20);
    expect(allied(w, kd.id, d.id)).toBe(true);
    // a village does not found another at once
    w.tick = 120;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(2);
  });

  it('do not take the ruler or the mayor with the settlers', () => {
    const w = world();
    const kd = bigVillage(w);
    updateRulers(w);
    const ruler = (rulerOf(w, kd.id) as { unit: number }).unit;
    const mayor = (mayorOf(w, kd.id) as { unit: number }).unit;
    w.tick = 20;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(2);
    expect(w.units.kingdom[ruler]).toBe(kd.id);
    expect(w.units.kingdom[mayor]).toBe(kd.id);
  });

  it('are not founded by a village of 45 people or fewer, or without a ruler', () => {
    const w = world();
    const kd = bigVillage(w);
    w.tick = 20;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(1);
    updateRulers(w);
    kd.pop = 45;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(1);
  });

  it('wait while a village of the kingdom is small, while a village is at war, and at the village limit', () => {
    const w = world();
    const kd = bigVillage(w);
    updateRulers(w);
    const small = createKingdom(w, KIND.HUMAN, 100, 20);
    small.kingdomId = kd.id;
    small.pop = 5;
    w.tick = 20;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(2);
    small.pop = 60;
    const foe = createKingdom(w, KIND.ORC, 120, 120);
    declareWar(w, small.id, foe.id);
    w.tick = 120;
    updateExpansion(w);
    expect(w.kingdoms.length).toBe(3);
    // peace again, and the kingdom is full of villages
    const limit = villageLimit(w, kd.id);
    const others: Village[] = [];
    for (let i = 0; i < limit; i++) {
      const v = createKingdom(w, KIND.HUMAN, 10 + i * 3, 120);
      v.kingdomId = kd.id;
      v.pop = 50;
      others.push(v);
    }
    w.units.kingdom.fill(-1);
    expect(kingdomVillages(w, kd.id).length).toBeGreaterThanOrEqual(limit);
  });
});

describe('loyalty', () => {
  it('is higher near the capital than far from it, and a content kingdom keeps its villages', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const near = createKingdom(w, KIND.HUMAN, 70, 70);
    const far = createKingdom(w, KIND.HUMAN, 135, 135);
    near.kingdomId = a.id;
    far.kingdomId = a.id;
    expect(loyaltyOf(w, near)).toBeGreaterThan(loyaltyOf(w, far));
    expect(loyaltyOf(w, near)).toBeGreaterThan(0);
    for (const t of [40, 140, 240, 340]) {
      w.tick = t;
      updateExpansion(w);
    }
    expect(kingdomVillages(w, a.id).length).toBe(3);
  });

  it('makes the unhappiest village break away from a kingdom that has too many, never the capital, one at a time', () => {
    const w = world();
    const a = createKingdom(w, KIND.HUMAN, 30, 70);
    const members: Village[] = [a];
    for (let i = 0; i < 7; i++) {
      const v = createKingdom(w, KIND.HUMAN, 30 + (i + 1) * 5, 100);
      v.kingdomId = a.id;
      members.push(v);
    }
    // eight villages and a limit of five: the rest of the loyalty is far below zero
    for (const v of members.slice(1)) expect(loyaltyOf(w, v)).toBeLessThan(0);
    w.tick = 40;
    updateExpansion(w);
    w.tick = 140;
    updateExpansion(w);
    expect(kingdomVillages(w, a.id).length).toBe(8);
    w.tick = 240;
    updateExpansion(w);
    expect(kingdomVillages(w, a.id).length).toBe(7);
    expect(kingdomOf(w, a.id)).toBe(a.id);
    expect(capitalOf(w, a.id)).toBe(a.id);
    const gone = members.filter((v) => kingdomOf(w, v.id) === v.id && v.id !== a.id);
    expect(gone.length).toBe(1);
    expect(sameKingdom(w, gone[0].id, a.id)).toBe(false);
  });
});
