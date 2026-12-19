import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { TRAITS, TRAIT, TRAIT_COUNT, TRAIT_FOUNDER_FLAG, GENE, GENE_COUNT } from '../src/shared/traits';
import type { World } from '../src/sim/world';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { hasTrait, giveTrait, setGene, geneLevel, inheritFrom } from '../src/sim/traits';
import { updateCulture } from '../src/sim/culture';
import { flatWorld } from './helpers';

function adult(w: World, x: number): number {
  const i = spawnUnit(w, KIND.HUMAN, x, 10.5, -1, 30);
  w.units.traits[i] = 0;
  w.units.genes[i] = 0;
  return i;
}

function babies(w: World, mom: number, dad: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const b = spawnUnit(w, KIND.HUMAN, 10.5 + (k % 40) * 0.5, 20.5, -1, 0);
    inheritFrom(w, b, mom, dad);
    out.push(b);
  }
  return out;
}

describe('what a child gets from its parents', () => {
  it('takes each gene from one parent or the other, and clears the mark of having no known ancestry', () => {
    const w = flatWorld(64, 3);
    const mom = adult(w, 10.5);
    const dad = adult(w, 12.5);
    for (let g = 0; g < GENE.MUTAGENIC; g++) setGene(w, mom, g, 3);
    const kids = babies(w, mom, dad, 300);
    for (let g = 0; g < GENE.MUTAGENIC; g++) {
      let high = 0;
      for (const k of kids) if (geneLevel(w, k, g) >= 2) high++;
      expect(high).toBeGreaterThan(105);
      expect(high).toBeLessThan(195);
    }
    for (const k of kids) expect(w.units.traits[k] & TRAIT_FOUNDER_FLAG).toBe(0);
  });

  it('changes genes far more often when a parent has the mutagenic gene', () => {
    const w = flatWorld(64, 3);
    const mom = adult(w, 10.5);
    const dad = adult(w, 12.5);
    const plain = babies(w, mom, dad, 300);
    setGene(w, mom, GENE.MUTAGENIC, 3);
    const mutagenic = babies(w, mom, dad, 300);
    let low = 0;
    let high = 0;
    for (const k of plain) for (let g = 0; g < GENE.MUTAGENIC; g++) if (geneLevel(w, k, g) > 0) low++;
    for (const k of mutagenic) for (let g = 0; g < GENE.MUTAGENIC; g++) if (geneLevel(w, k, g) > 0) high++;
    expect(low).toBeLessThan(100);
    expect(high).toBeGreaterThan(low + 80);
  });

  it('passes on traits more often when both parents have them, never gives two opposites, and rarely adds one neither parent has', () => {
    const w = flatWorld(64, 3);
    const mom = adult(w, 10.5);
    const dad = adult(w, 12.5);
    giveTrait(w, mom, TRAIT.STRONG);
    giveTrait(w, mom, TRAIT.BRAVE);
    giveTrait(w, dad, TRAIT.STRONG);
    giveTrait(w, dad, TRAIT.KIND);
    const kids = babies(w, mom, dad, 300);
    let strong = 0;
    let brave = 0;
    let other = 0;
    for (const k of kids) {
      if (hasTrait(w, k, TRAIT.STRONG)) strong++;
      if (hasTrait(w, k, TRAIT.BRAVE)) brave++;
      for (let t = 0; t < TRAIT_COUNT; t++) {
        if (hasTrait(w, k, t) && t !== TRAIT.STRONG && t !== TRAIT.BRAVE && t !== TRAIT.KIND) {
          other++;
          break;
        }
      }
      for (const t of TRAITS) if (t.opposite >= 0 && hasTrait(w, k, t.id)) expect(hasTrait(w, k, t.opposite)).toBe(false);
    }
    expect(strong).toBeGreaterThan(brave);
    expect(strong).toBeGreaterThan(70);
    expect(strong).toBeLessThan(240);
    expect(other).toBeLessThan(90);
  });

  it('keeps opposite traits of two parents apart, and works with one known parent', () => {
    const w = flatWorld(64, 3);
    const mom = adult(w, 10.5);
    const dad = adult(w, 12.5);
    giveTrait(w, mom, TRAIT.STRONG);
    giveTrait(w, dad, TRAIT.WEAK);
    for (const k of babies(w, mom, dad, 200)) expect(hasTrait(w, k, TRAIT.STRONG) && hasTrait(w, k, TRAIT.WEAK)).toBe(false);
    for (let g = 0; g < GENE_COUNT; g++) setGene(w, mom, g, 0);
    setGene(w, mom, GENE.HEALTH, 3);
    const kids = babies(w, mom, -1, 100);
    let high = 0;
    for (const k of kids) if (geneLevel(w, k, GENE.HEALTH) >= 2) high++;
    expect(high).toBeGreaterThan(85);
  });

  it('leaves a person with no known parent as they were rolled', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    const traits = w.units.traits[i];
    const genes = w.units.genes[i];
    inheritFrom(w, i, -1, -1);
    expect(w.units.traits[i]).toBe(traits);
    expect(w.units.genes[i]).toBe(genes);
    expect(traits & TRAIT_FOUNDER_FLAG).not.toBe(0);
  });

  it('happens for a baby born in a village, when its parents are found', () => {
    const w = flatWorld(100, 5);
    const a = createKingdom(w, KIND.HUMAN, 40, 50);
    const u = w.units;
    const father = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 70);
    const mother = spawnUnit(w, KIND.HUMAN, 41.5, 50.5, a.id, 45);
    u.sex[father] = 0;
    u.sex[mother] = 1;
    u.ty[mother] = 60;
    for (let g = 0; g < GENE.MUTAGENIC; g++) {
      setGene(w, father, g, 3);
      setGene(w, mother, g, 3);
    }
    setGene(w, father, GENE.MUTAGENIC, 0);
    setGene(w, mother, GENE.MUTAGENIC, 0);
    setGene(w, father, GENE.HARMFUL, 0);
    setGene(w, mother, GENE.HARMFUL, 0);
    const baby = spawnUnit(w, KIND.HUMAN, 40.5, 50.5, a.id, 1.0);
    expect(u.traits[baby] & TRAIT_FOUNDER_FLAG).not.toBe(0);
    updateCulture(w);
    expect(u.traits[baby] & TRAIT_FOUNDER_FLAG).toBe(0);
    for (let g = 0; g < GENE.MUTAGENIC; g++) expect(geneLevel(w, baby, g)).toBeGreaterThanOrEqual(2);
  });
});
