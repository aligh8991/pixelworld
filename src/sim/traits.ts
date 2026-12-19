import { TRAITS, TRAIT_COUNT, TRAIT_FOUNDER_FLAG, GENES, GENE, GENE_COUNT, STAT_LIMITS, PERCENT_STATS } from '../shared/traits';
import type { StatKey } from '../shared/traits';
import type { World } from './world';

// What a person has: traits (one bit each, see shared/traits.ts) and genes (two bits each), and what they add up to.
// Rolled from a hash of the person's number and the world seed, never from the world's random numbers, so the same world gives the same people and nothing else in the game moves.
// Only people have them; animals keep the names and traits of culture.ts.
function mix(a: number, b: number, c: number): number {
  let h = Math.imul(a + 1, 2654435761) ^ Math.imul(b | 0, 2246822519) ^ Math.imul(c + 7, 374761393);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  return h >>> 0;
}

// the same person always gets the same run of numbers between 0 and 1
function stream(w: World, i: number, salt: number): () => number {
  const pid = w.units.pid[i];
  let k = 0;
  return () => mix(pid, w.seed, salt + k++ * 101) / 4294967296;
}

export function hasTrait(w: World, i: number, t: number): boolean {
  return (w.units.traits[i] & (1 << t)) !== 0;
}

// Gives a trait. A person who holds the opposite trait loses it and takes this one instead. Returns false when they had the trait already.
export function giveTrait(w: World, i: number, t: number): boolean {
  if (hasTrait(w, i, t)) return false;
  const opp = TRAITS[t].opposite;
  if (opp >= 0) w.units.traits[i] &= ~(1 << opp);
  w.units.traits[i] |= 1 << t;
  return true;
}

export function geneLevel(w: World, i: number, g: number): number {
  return (w.units.genes[i] >> (2 * g)) & 3;
}

export function setGene(w: World, i: number, g: number, level: number): void {
  const l = Math.max(0, Math.min(3, Math.floor(level)));
  w.units.genes[i] = (w.units.genes[i] & ~(3 << (2 * g))) | (l << (2 * g));
}

// Genes for someone with no known parents: most levels are 0, and the higher ones are rare.
export function rollGenes(w: World, i: number): void {
  const next = stream(w, i, 5000);
  w.units.genes[i] = 0;
  for (let g = 0; g < GENE_COUNT; g++) {
    const r = next();
    const level = g < GENE.MUTAGENIC ? (r < 0.7 ? 0 : r < 0.9 ? 1 : r < 0.98 ? 2 : 3) : r < 0.9 ? 0 : r < 0.98 ? 1 : 2;
    setGene(w, i, g, level);
  }
}

function rollTraits(w: World, i: number): void {
  const next = stream(w, i, 9000);
  const r = next();
  const want = r < 0.3 ? 0 : r < 0.65 ? 1 : r < 0.9 ? 2 : 3;
  let have = 0;
  for (let tries = 0; tries < 16 && have < want; tries++) {
    const t = Math.floor(next() * TRAIT_COUNT);
    const opp = TRAITS[t].opposite;
    if (hasTrait(w, i, t) || (opp >= 0 && hasTrait(w, i, opp))) continue;
    giveTrait(w, i, t);
    have++;
  }
}

// The traits and genes of a person who was placed by the god or who came from an old save: rolled, and marked as having no known ancestry.
export function rollFounder(w: World, i: number): void {
  w.units.traits[i] = TRAIT_FOUNDER_FLAG;
  rollTraits(w, i);
  rollGenes(w, i);
}

// what a person's traits and genes add up to: multipliers for the percentage stats (1 is the plain value) and points for happy, aura and luck
export type Mods = Record<StatKey, number>;

export function modsOf(w: World, i: number): Mods {
  const sum: Mods = { damage: 0, speed: 0, health: 0, lifespan: 0, fertility: 0, work: 0, learn: 0, rule: 0, diplomacy: 0, happy: 0, aura: 0, luck: 0 };
  const bits = w.units.traits[i];
  for (let t = 0; t < TRAIT_COUNT; t++) {
    if ((bits & (1 << t)) === 0) continue;
    const fx = TRAITS[t].effects;
    (Object.keys(fx) as StatKey[]).forEach((k) => {
      sum[k] += fx[k] as number;
    });
  }
  // a harmful gene dulls the effect of all the others
  const dull = 1 - GENES[GENE.HARMFUL].steps[geneLevel(w, i, GENE.HARMFUL)] / 100;
  for (let g = 0; g < GENE.MUTAGENIC; g++) {
    const stat = GENES[g].stat;
    if (stat !== null) sum[stat] += GENES[g].steps[geneLevel(w, i, g)] * dull;
  }
  const out: Mods = { damage: 1, speed: 1, health: 1, lifespan: 1, fertility: 1, work: 1, learn: 1, rule: 1, diplomacy: 1, happy: 0, aura: 0, luck: 0 };
  (Object.keys(out) as StatKey[]).forEach((k) => {
    const lim = STAT_LIMITS[k];
    const v = PERCENT_STATS.indexOf(k) >= 0 ? 1 + sum[k] / 100 : sum[k];
    out[k] = Math.max(lim[0], Math.min(lim[1], v));
  });
  return out;
}
