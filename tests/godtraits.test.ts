import { describe, it, expect } from 'vitest';
import { TRAIT } from '../src/shared/traits';
import { spawnUnit } from '../src/sim/units';
import { applyEdit } from '../src/sim/edit';
import { hasTrait, geneLevel, modsOf } from '../src/sim/traits';
import { flatWorld } from './helpers';

// one grown-up with no traits and no genes, on a flat world; the god's orders carry the number of the trait or gene in the name
function person() {
  const w = flatWorld(32);
  const i = spawnUnit(w, 0, 10, 10, -1, 30);
  w.units.traits[i] = 0;
  w.units.genes[i] = 0;
  const order = (op: 'givetrait' | 'taketrait' | 'geneup' | 'genedown', n: number) => applyEdit(w, { op, unit: i, kingdom: -1, name: String(n) });
  return { w, i, order };
}

describe('the powers of the god over traits and genes', () => {
  it('gives a trait, and the opposite trait goes', () => {
    const { w, i, order } = person();
    order('givetrait', TRAIT.STRONG);
    expect(hasTrait(w, i, TRAIT.STRONG)).toBe(true);
    order('givetrait', TRAIT.WEAK);
    expect(hasTrait(w, i, TRAIT.WEAK)).toBe(true);
    expect(hasTrait(w, i, TRAIT.STRONG)).toBe(false);
  });

  it('takes a trait away', () => {
    const { w, i, order } = person();
    order('givetrait', TRAIT.FAST);
    order('taketrait', TRAIT.FAST);
    expect(hasTrait(w, i, TRAIT.FAST)).toBe(false);
  });

  it('raises and lowers a gene between level 0 and 3', () => {
    const { w, i, order } = person();
    order('genedown', 0);
    expect(geneLevel(w, i, 0)).toBe(0);
    for (let n = 0; n < 5; n++) order('geneup', 0);
    expect(geneLevel(w, i, 0)).toBe(3);
    order('genedown', 0);
    expect(geneLevel(w, i, 0)).toBe(2);
  });

  it('lets the lifespan follow: a long-lived trait lengthens life, and taking it away brings it back', () => {
    const { w, i, order } = person();
    const before = w.units.maxAge[i];
    order('givetrait', TRAIT.LONG_LIVED);
    expect(w.units.maxAge[i]).toBeCloseTo(before * modsOf(w, i).lifespan, 5);
    expect(w.units.maxAge[i]).toBeGreaterThan(before);
    order('taketrait', TRAIT.LONG_LIVED);
    expect(w.units.maxAge[i]).toBeCloseTo(before, 5);
  });

  it('ignores a bad number, and leaves an animal alone', () => {
    const { w, i, order } = person();
    order('givetrait', 99);
    expect(w.units.traits[i]).toBe(0);
    const sheep = spawnUnit(w, 4, 12, 12, -1, 3);
    const had = w.units.traits[sheep];
    applyEdit(w, { op: 'givetrait', unit: sheep, kingdom: -1, name: String(TRAIT.STRONG) });
    expect(w.units.traits[sheep]).toBe(had);
  });
});
