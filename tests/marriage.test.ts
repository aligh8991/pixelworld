import { describe, it, expect } from 'vitest';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit, killUnit } from '../src/sim/units';
import { updateCulture, spouseOf, exportFamilies, importFamilies, moodScore } from '../src/sim/culture';
import { giveTrait } from '../src/sim/traits';
import { rebuildGrid } from '../src/sim/world';
import { TRAIT } from '../src/shared/traits';
import { flatWorld } from './helpers';
import type { World } from '../src/sim/world';

// a man and a woman, grown up, side by side in one village on a flat world
function pair() {
  const w = flatWorld(48);
  const kd = createKingdom(w, 0, 24, 24);
  const man = spawnUnit(w, 0, 24, 24, kd.id, 30);
  const woman = spawnUnit(w, 0, 25, 24, kd.id, 30);
  w.units.sex[man] = 0;
  w.units.sex[woman] = 1;
  return { w, kd, man, woman };
}

// every tenth second is a time for marrying; the grid of the units is made again before each one, as a tick does
function turns(w: World, from: number, count: number): void {
  for (let t = from; t < from + count; t++) {
    w.tick = t * 100;
    rebuildGrid(w);
    updateCulture(w);
  }
}

describe('marriage', () => {
  it('a man and a woman of one village marry', () => {
    const { w, man, woman } = pair();
    turns(w, 1, 200);
    expect(spouseOf(w, man)).toBe(woman);
    expect(spouseOf(w, woman)).toBe(man);
  });

  it('a brother and a sister never marry', () => {
    const { w, man, woman } = pair();
    const u = w.units;
    importFamilies(w, { v: 2, seen: [], kin: [[u.pid[man], 9001, 9002, 0], [u.pid[woman], 9001, 9002, 0]], marriages: [] });
    turns(w, 1, 300);
    expect(spouseOf(w, man)).toBe(-1);
    expect(spouseOf(w, woman)).toBe(-1);
  });

  it('a half brother and a half sister never marry', () => {
    const { w, man, woman } = pair();
    const u = w.units;
    importFamilies(w, { v: 2, seen: [], kin: [[u.pid[man], 9001, 9002, 0], [u.pid[woman], 9001, 9003, 0]], marriages: [] });
    turns(w, 1, 300);
    expect(spouseOf(w, man)).toBe(-1);
  });

  it('a grandfather and a granddaughter never marry', () => {
    const { w, man, woman } = pair();
    const u = w.units;
    importFamilies(w, { v: 2, seen: [], kin: [[u.pid[woman], 9001, 9002, 0], [9001, u.pid[man], 9003, 0]], marriages: [] });
    turns(w, 1, 300);
    expect(spouseOf(w, man)).toBe(-1);
  });

  it('cousins may marry', () => {
    const { w, man, woman } = pair();
    const u = w.units;
    // the two have different parents, who are brother and sister: the same grandparents
    importFamilies(w, { v: 2, seen: [], kin: [[u.pid[man], 8001, 8002, 0], [u.pid[woman], 8003, 8004, 0], [8001, 7001, 7002, 0], [8003, 7001, 7002, 0]], marriages: [] });
    turns(w, 1, 200);
    expect(spouseOf(w, man)).toBe(woman);
  });

  it('a widow is free to marry again', () => {
    const { w, kd, man, woman } = pair();
    turns(w, 1, 200);
    expect(spouseOf(w, woman)).toBe(man);
    killUnit(w, man, 'old age');
    const second = spawnUnit(w, 0, 26, 24, kd.id, 30);
    w.units.sex[second] = 0;
    turns(w, 201, 200);
    expect(spouseOf(w, woman)).toBe(second);
  });

  it('is saved with the families and comes back', () => {
    const { w, man, woman } = pair();
    turns(w, 1, 200);
    const saved = exportFamilies(w);
    expect(saved.marriages.length).toBe(1);
    importFamilies(w, { v: 2, seen: [], kin: [], marriages: [] });
    expect(spouseOf(w, man)).toBe(-1);
    importFamilies(w, saved);
    expect(spouseOf(w, man)).toBe(woman);
  });
});

describe('the mood of a person', () => {
  it('follows the happiness of their traits', () => {
    const { w, man } = pair();
    w.units.traits[man] = 0;
    w.units.genes[man] = 0;
    const plain = moodScore(w, man);
    giveTrait(w, man, TRAIT.BLESSED);
    expect(moodScore(w, man)).toBeGreaterThan(plain);
  });
});
