import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { TRAITS, TRAIT, GENES, GENE, GENE_COUNT, TRAIT_COUNT } from '../src/shared/traits';
import { ICONS } from '../src/ui/pixelIcons';
import { spawnUnit } from '../src/sim/units';
import { giveTrait, setGene, inheritFrom } from '../src/sim/traits';
import { buildUnitView } from '../src/sim/unitView';
import { flatWorld } from './helpers';

describe('the icons of the traits and the genes', () => {
  it('exist for all 30 traits, all 8 genes and the tab, with rows of one width and a colour for every letter', () => {
    const names: string[] = ['dna'];
    for (let t = 0; t < TRAIT_COUNT; t++) names.push('trait' + t);
    for (let g = 0; g < GENE_COUNT; g++) names.push('gene' + g);
    for (const name of names) {
      const art = ICONS[name];
      expect(art, name).toBeDefined();
      expect(art.rows.length, name).toBeGreaterThanOrEqual(4);
      for (const row of art.rows) {
        expect(row.length, name + ' ' + row).toBe(9);
        for (const c of row) if (c !== '.') expect(art.palette[c], name + ' letter ' + c).toBeDefined();
      }
    }
    expect(GENES.length).toBe(GENE_COUNT);
    expect(TRAITS.length).toBe(TRAIT_COUNT);
  });
});

describe('the creature view of a person', () => {
  it('lists the traits and the level of each gene, and says whether they were rolled by the world', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    w.units.traits[i] = 0;
    w.units.genes[i] = 0;
    giveTrait(w, i, TRAIT.LAZY);
    giveTrait(w, i, TRAIT.STRONG);
    setGene(w, i, GENE.DAMAGE, 2);
    const v = buildUnitView(w, i);
    expect(v.traits).toEqual([TRAIT.STRONG, TRAIT.LAZY]);
    expect(v.genes?.length).toBe(GENE_COUNT);
    expect(v.genes?.[GENE.DAMAGE]).toBe(2);
    expect(v.founder).toBe(false);
    const fresh = spawnUnit(w, KIND.HUMAN, 12.5, 10.5, -1, 20);
    expect(buildUnitView(w, fresh).founder).toBe(true);
    const baby = spawnUnit(w, KIND.HUMAN, 14.5, 10.5, -1, 0);
    inheritFrom(w, baby, i, fresh);
    expect(buildUnitView(w, baby).founder).toBe(false);
  });

  it('has no traits or genes for an animal', () => {
    const w = flatWorld(64, 3);
    const sheep = spawnUnit(w, KIND.SHEEP, 10.5, 10.5, -1, 3);
    const v = buildUnitView(w, sheep);
    expect(v.traits).toBeUndefined();
    expect(v.genes).toBeUndefined();
    expect(v.founder).toBeUndefined();
  });
});
