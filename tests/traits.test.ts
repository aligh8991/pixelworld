import { describe, it, expect } from 'vitest';
import { KIND } from '../src/shared/constants';
import { TRAITS, TRAIT, TRAIT_COUNT, TRAIT_FOUNDER_FLAG, GENES, GENE, GENE_COUNT } from '../src/shared/traits';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { hasTrait, giveTrait, setGene, geneLevel, modsOf } from '../src/sim/traits';
import { personTraits } from '../src/sim/culture';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';
import { flatWorld } from './helpers';

function crowd(w: World, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(spawnUnit(w, KIND.HUMAN, 5.5 + (k % 50), 5.5 + Math.floor(k / 50) * 3, -1, 20));
  return out;
}

describe('the catalog', () => {
  it('has 30 traits whose opposites point at each other, and 8 genes with rising levels', () => {
    expect(TRAITS.length).toBe(TRAIT_COUNT);
    TRAITS.forEach((t, i) => {
      expect(t.id).toBe(i);
      if (t.opposite >= 0) {
        expect(t.opposite).not.toBe(i);
        expect(TRAITS[t.opposite].opposite).toBe(i);
      }
    });
    expect(new Set(TRAITS.map((t) => t.name)).size).toBe(30);
    expect(TRAITS.filter((t) => t.group === 'body').length).toBe(10);
    expect(TRAITS.filter((t) => t.group === 'mind').length).toBe(14);
    expect(TRAITS.filter((t) => t.group === 'spirit').length).toBe(6);
    expect(TRAITS.filter((t) => t.opposite >= 0).length).toBe(24);
    expect(GENES.length).toBe(GENE_COUNT);
    GENES.forEach((g, i) => {
      expect(g.id).toBe(i);
      expect(g.steps.length).toBe(4);
      expect(g.steps[0]).toBe(0);
      for (let l = 1; l < 4; l++) expect(g.steps[l]).toBeGreaterThan(g.steps[l - 1]);
    });
  });
});

describe('the people a god places', () => {
  it('get traits and genes from their number, never both of two opposites, the same every time, and none for animals', () => {
    const w = flatWorld(64, 3);
    const people = crowd(w, 150);
    let withTraits = 0;
    let withGenes = 0;
    for (const i of people) {
      const bits = w.units.traits[i];
      expect(bits & TRAIT_FOUNDER_FLAG).not.toBe(0);
      let any = false;
      for (const t of TRAITS) {
        if ((bits & (1 << t.id)) === 0) continue;
        any = true;
        if (t.opposite >= 0) expect(hasTrait(w, i, t.opposite)).toBe(false);
      }
      if (any) withTraits++;
      let genes = false;
      for (let g = 0; g < GENE_COUNT; g++) {
        expect(geneLevel(w, i, g)).toBeLessThanOrEqual(3);
        if (geneLevel(w, i, g) > 0) genes = true;
      }
      if (genes) withGenes++;
    }
    expect(withTraits).toBeGreaterThan(80);
    expect(withTraits).toBeLessThan(150);
    expect(withGenes).toBeGreaterThan(50);
    const again = flatWorld(64, 3);
    const same = crowd(again, 150);
    for (let k = 0; k < 150; k++) {
      expect(again.units.traits[same[k]]).toBe(w.units.traits[people[k]]);
      expect(again.units.genes[same[k]]).toBe(w.units.genes[people[k]]);
    }
    const sheep = spawnUnit(w, KIND.SHEEP, 30.5, 40.5, -1, 3);
    expect(w.units.traits[sheep]).toBe(0);
    expect(w.units.genes[sheep]).toBe(0);
  });
});

describe('what traits and genes add up to', () => {
  it('gives a trait, drops its opposite, and adds the effects of traits and genes', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    w.units.traits[i] = 0;
    w.units.genes[i] = 0;
    expect(giveTrait(w, i, TRAIT.STRONG)).toBe(true);
    expect(giveTrait(w, i, TRAIT.STRONG)).toBe(false);
    let m = modsOf(w, i);
    expect(m.damage).toBeCloseTo(1.25);
    expect(m.work).toBeCloseTo(1.1);
    expect(giveTrait(w, i, TRAIT.WEAK)).toBe(true);
    expect(hasTrait(w, i, TRAIT.STRONG)).toBe(false);
    expect(hasTrait(w, i, TRAIT.WEAK)).toBe(true);
    m = modsOf(w, i);
    expect(m.damage).toBeCloseTo(0.75);
    // a gene adds to the stat, and a harmful gene dulls it
    w.units.traits[i] = 0;
    setGene(w, i, GENE.DAMAGE, 3);
    expect(geneLevel(w, i, GENE.DAMAGE)).toBe(3);
    expect(modsOf(w, i).damage).toBeCloseTo(1.4);
    setGene(w, i, GENE.HARMFUL, 3);
    expect(modsOf(w, i).damage).toBeCloseTo(1.28);
  });

  it('stays between the lowest and the highest, however many traits a person has', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 10.5, 10.5, -1, 20);
    w.units.traits[i] = 0;
    for (const t of TRAITS) if (t.tone > 0) giveTrait(w, i, t.id);
    for (let g = 0; g < GENE.MUTAGENIC; g++) setGene(w, i, g, 3);
    const high = modsOf(w, i);
    expect(high.damage).toBeLessThanOrEqual(2.5);
    expect(high.speed).toBeLessThanOrEqual(1.6);
    expect(high.health).toBeLessThanOrEqual(2.5);
    expect(high.happy).toBeLessThanOrEqual(30);
    w.units.traits[i] = 0;
    w.units.genes[i] = 0;
    for (const t of TRAITS) if (t.tone < 0) giveTrait(w, i, t.id);
    const low = modsOf(w, i);
    expect(low.damage).toBeGreaterThanOrEqual(0.5);
    expect(low.fertility).toBeGreaterThanOrEqual(0.1);
    expect(low.happy).toBeGreaterThanOrEqual(-30);
  });
});

describe('saving traits and genes', () => {
  it('keeps them through a save and load', () => {
    const w = flatWorld(64, 3);
    crowd(w, 40);
    const back = deserializeWorld(serializeWorld(w));
    for (let i = 0; i < w.units.count; i++) {
      expect(back.units.traits[i]).toBe(w.units.traits[i]);
      expect(back.units.genes[i]).toBe(w.units.genes[i]);
    }
  });

  it('gives everyone in an old save genes and the old traits that have a match, and marks them as having no known ancestry', () => {
    const w = flatWorld(64, 3);
    crowd(w, 60);
    const d = serializeWorld(w);
    const units: any = d.units;
    delete units.traits;
    delete units.genes;
    const back = deserializeWorld(d);
    const keep: Record<string, number> = { strong: TRAIT.STRONG, kind: TRAIT.KIND, clever: TRAIT.CLEVER, lazy: TRAIT.LAZY, hardy: TRAIT.TOUGH };
    let checked = 0;
    let genes = 0;
    for (let i = 0; i < back.units.count; i++) {
      expect(back.units.traits[i] & TRAIT_FOUNDER_FLAG).not.toBe(0);
      for (const t of TRAITS) if (t.opposite >= 0 && hasTrait(back, i, t.id)) expect(hasTrait(back, i, t.opposite)).toBe(false);
      for (const name of personTraits(back, i)) {
        if (keep[name] === undefined) continue;
        checked++;
        expect(hasTrait(back, i, keep[name])).toBe(true);
      }
      if (back.units.genes[i] !== 0) genes++;
    }
    expect(checked).toBeGreaterThan(5);
    expect(genes).toBeGreaterThan(5);
  });
});
