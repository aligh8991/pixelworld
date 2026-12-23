import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { soldier } from '../src/sim/war';
import { attackOf, takenOf, gradeOf, GRADES } from '../src/sim/arms';
import { carriedText } from '../src/sim/gear';
import { DISCOVERIES, addKnowledge, libraryBonus, BOOK_BONUS_CAP } from '../src/sim/knowledge';
import { flatWorld } from './helpers';

// Better metals than iron are the secrets of new discoveries, and the books of a kingdom make it learn faster.

function armed() {
  const w = flatWorld(64, 3);
  const kd = createKingdom(w, KIND.HUMAN, 20, 20);
  kd.plan.push({ t: BX.SMITHY, v: 0, x: 24, y: 24, w: 0, s: 0, work: 1, st: 2, stage: 0, gen: false });
  w.bld[24 * 64 + 24] = BX.SMITHY;
  kd.iron = 5;
  const s = spawnUnit(w, KIND.HUMAN, 20.5, 26.5, kd.id, 20);
  soldier[s] = 1;
  return { w, kd, s };
}

describe('gear grades', () => {
  it('come with the last discoveries, in order', () => {
    const keys = DISCOVERIES.map((d) => d.key);
    expect(keys.slice(0, 8)).toEqual(['writing', 'irrigation', 'masonry', 'carpentry', 'medicine', 'metallurgy', 'philosophy', 'astronomy']);
    expect(keys.slice(8)).toEqual(['steelmaking', 'mythril', 'adamantine']);
    for (let i = 1; i < DISCOVERIES.length; i++) expect(DISCOVERIES[i].cost).toBeGreaterThan(DISCOVERIES[i - 1].cost);
    expect(GRADES.map((g) => g.discovery)).toEqual(['steelmaking', 'mythril', 'adamantine']);
  });

  it('make soldiers hit harder and take less damage when the kingdom knows the secret and has the materials', () => {
    const { w, kd, s } = armed();
    const power0 = attackOf(w, s);
    const taken0 = takenOf(w, s);
    expect(gradeOf(w, kd.id)).toBe(-1);
    // steel: the discovery, a smithy and iron
    addKnowledge(w, kd.id, 330);
    w.tick += 20;
    expect(gradeOf(w, kd.id)).toBe(0);
    expect(attackOf(w, s) / power0).toBeCloseTo(1.12, 5);
    expect(takenOf(w, s) / taken0).toBeCloseTo(0.92, 5);
    expect(carriedText(w, s)).toContain('Steel');
    // mythril: the discovery and gems
    addKnowledge(w, kd.id, 100);
    kd.gems = 1;
    w.tick += 20;
    expect(gradeOf(w, kd.id)).toBe(1);
    expect(attackOf(w, s) / power0).toBeCloseTo(1.25, 5);
    expect(takenOf(w, s) / taken0).toBeCloseTo(0.85, 5);
    // adamantine: the discovery, gems and gold
    addKnowledge(w, kd.id, 150);
    kd.gold = 1;
    w.tick += 20;
    expect(gradeOf(w, kd.id)).toBe(2);
    expect(attackOf(w, s) / power0).toBeCloseTo(1.4, 5);
    expect(carriedText(w, s)).toContain('Adamantine');
    soldier[s] = 0;
  });

  it('do nothing without a smithy, or without the secret', () => {
    const { w, kd, s } = armed();
    addKnowledge(w, kd.id, 600);
    kd.gems = 1;
    kd.gold = 1;
    w.bld[24 * 64 + 24] = 0;
    w.tick += 20;
    expect(gradeOf(w, kd.id)).toBe(-1);
    const other = createKingdom(w, KIND.HUMAN, 40, 40);
    other.plan.push({ t: BX.SMITHY, v: 0, x: 44, y: 44, w: 0, s: 0, work: 1, st: 2, stage: 0, gen: false });
    w.bld[44 * 64 + 44] = BX.SMITHY;
    other.iron = 5;
    w.tick += 20;
    expect(gradeOf(w, other.id)).toBe(-1);
    soldier[s] = 0;
  });
});

describe('books', () => {
  it('speed up learning by one in a hundred for every book, up to half as much again', () => {
    expect(libraryBonus(0)).toBe(0);
    expect(libraryBonus(10)).toBeCloseTo(0.1, 5);
    expect(libraryBonus(1000)).toBe(BOOK_BONUS_CAP);
    expect(libraryBonus(-3)).toBe(0);
  });
});
