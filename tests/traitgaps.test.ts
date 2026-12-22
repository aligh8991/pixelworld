import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { TRAIT } from '../src/shared/traits';
import { BX } from '../src/shared/buildings';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { moodScore, HOLY_MOOD } from '../src/sim/culture';
import { resistance, harmTaken, BLESSED_RESIST, CURSED_RESIST } from '../src/sim/resist';
import { leaveWanderers } from '../src/sim/expand';
import { flatWorld } from './helpers';

describe('blessed and cursed people in fire and lightning', () => {
  it('take less harm when blessed and more when cursed, and animals take the plain harm', () => {
    const w = flatWorld(140, 11);
    const plain = spawnUnit(w, KIND.HUMAN, 20.5, 20.5, -1, 20);
    const blessed = spawnUnit(w, KIND.HUMAN, 22.5, 20.5, -1, 20);
    const cursed = spawnUnit(w, KIND.HUMAN, 24.5, 20.5, -1, 20);
    const sheep = spawnUnit(w, KIND.SHEEP, 26.5, 20.5, -1, 3);
    w.units.traits[plain] = 0;
    w.units.traits[blessed] = 1 << TRAIT.BLESSED;
    w.units.traits[cursed] = 1 << TRAIT.CURSED;
    w.units.traits[sheep] = 1 << TRAIT.BLESSED;
    expect(resistance(w, plain)).toBe(1);
    expect(resistance(w, blessed)).toBe(BLESSED_RESIST);
    expect(resistance(w, cursed)).toBe(CURSED_RESIST);
    expect(harmTaken(w, plain, 70)).toBeCloseTo(70, 5);
    expect(harmTaken(w, blessed, 70)).toBeCloseTo(70 / BLESSED_RESIST, 5);
    expect(harmTaken(w, cursed, 70)).toBeCloseTo(70 / CURSED_RESIST, 5);
    expect(harmTaken(w, sheep, 70)).toBeCloseTo(70, 5);
  });
});

describe('the mood of a pious person', () => {
  it('is higher in a village with a temple, and nobody else is touched', () => {
    const w = flatWorld(140, 11);
    const kd: any = createKingdom(w, KIND.HUMAN, 30, 70);
    const pious = spawnUnit(w, KIND.HUMAN, 30.5, 70.5, kd.id, 20);
    const other = spawnUnit(w, KIND.HUMAN, 31.5, 70.5, kd.id, 20);
    w.units.traits[pious] = 1 << TRAIT.PIOUS;
    w.units.traits[other] = 0;
    const before = moodScore(w, pious);
    const otherBefore = moodScore(w, other);
    const x = 60;
    const y = 60;
    kd.plan.push({ t: BX.TEMPLE, v: 0, x, y, w: 1, s: 1, work: 3, st: 2, stage: 0, gen: true });
    w.bld[y * w.size + x] = BX.TEMPLE;
    expect(moodScore(w, pious) - before).toBeCloseTo(HOLY_MOOD, 5);
    expect(moodScore(w, other)).toBeCloseTo(otherBefore, 5);
  });
});

describe('a wanderer who leaves for good', () => {
  it('leaves the kingdom only when the chance comes and the village is big enough', () => {
    const w = flatWorld(140, 11);
    const kd: any = createKingdom(w, KIND.HUMAN, 30, 70);
    const wanderer = spawnUnit(w, KIND.HUMAN, 30.5, 70.5, kd.id, 20);
    const plain = spawnUnit(w, KIND.HUMAN, 31.5, 70.5, kd.id, 20);
    w.units.traits[wanderer] = 1 << TRAIT.WANDERER;
    w.units.traits[plain] = 0;
    kd.pop = 30;
    expect(leaveWanderers(w, 0)).toBe(0);
    expect(w.units.kingdom[wanderer]).toBe(kd.id);
    kd.pop = 20;
    expect(leaveWanderers(w, 1)).toBe(0);
    expect(w.units.kingdom[wanderer]).toBe(kd.id);
    kd.pop = 30;
    expect(leaveWanderers(w, 1)).toBe(1);
    expect(w.units.kingdom[wanderer]).toBe(-1);
    expect(w.units.kingdom[plain]).toBe(kd.id);
  });
});
