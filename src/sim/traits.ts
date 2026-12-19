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

const ALL_TRAITS = (1 << TRAIT_COUNT) - 1;

export function hasTrait(w: World, i: number, t: number): boolean {
  return (w.units.traits[i] & (1 << t)) !== 0;
}

// the names of the traits a person has, in the order of the catalog, in small letters
export function traitNames(w: World, i: number): string[] {
  const out: string[] = [];
  for (const t of TRAITS) if (hasTrait(w, i, t.id)) out.push(t.name.toLowerCase());
  return out;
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

// the chance that a gene changes by one level at a birth, before the mutagenic gene of the parents is counted
const MUTATION = 0.03;

// A child of two parents (or of one, when the other is unknown: pass -1). Each gene comes from one parent or the other, and may change by one level, more often when a parent has the mutagenic gene.
// A trait of a parent is passed on more often when both parents have it, and less often the more traits the child has already; there is also a small chance of a trait that neither parent has.
// Opposite traits never meet in a child. With no parent at all the person is left as the roll of rollFounder made them.
// The lifespan of the child follows its new traits and genes.
export function inheritFrom(w: World, i: number, a: number, b: number): void {
  if (a < 0 && b < 0) return;
  const u = w.units;
  const lifeBefore = modsOf(w, i).lifespan;
  const pa = a >= 0 ? a : b;
  const pb = b >= 0 ? b : a;
  const next = stream(w, i, 7000);
  const mutagen = GENES[GENE.MUTAGENIC].steps;
  const mutate = MUTATION + Math.max(mutagen[geneLevel(w, pa, GENE.MUTAGENIC)], mutagen[geneLevel(w, pb, GENE.MUTAGENIC)]) / 100;
  u.genes[i] = 0;
  for (let g = 0; g < GENE_COUNT; g++) {
    const from = next() < 0.5 ? pa : pb;
    let level = geneLevel(w, from, g);
    const changes = next() < mutate;
    const up = next() < 0.5;
    if (changes) level += up ? 1 : -1;
    setGene(w, i, g, level);
  }
  u.traits[i] = 0;
  const both = a >= 0 && b >= 0;
  const bitsA = u.traits[pa] & ALL_TRAITS;
  const bitsB = u.traits[pb] & ALL_TRAITS;
  const start = Math.floor(next() * TRAIT_COUNT);
  let have = 0;
  for (let k = 0; k < TRAIT_COUNT; k++) {
    const t = (start + k) % TRAIT_COUNT;
    const inA = (bitsA >> t) & 1;
    const inB = (bitsB >> t) & 1;
    if (!inA && !inB) continue;
    const p = (both && inA && inB ? 0.55 : 0.35) * Math.pow(0.7, have);
    const roll = next();
    const opp = TRAITS[t].opposite;
    if (roll < p && !(opp >= 0 && hasTrait(w, i, opp))) {
      giveTrait(w, i, t);
      have++;
    }
  }
  const luck = next();
  const pick = Math.floor(next() * TRAIT_COUNT);
  const pickOpp = TRAITS[pick].opposite;
  if (luck < 0.2 * Math.pow(0.7, have) && !hasTrait(w, i, pick) && !(pickOpp >= 0 && hasTrait(w, i, pickOpp))) giveTrait(w, i, pick);
  u.maxAge[i] = (u.maxAge[i] / lifeBefore) * modsOf(w, i).lifespan;
}

// what a person's traits and genes add up to: multipliers for the percentage stats (1 is the plain value) and points for happy, aura and luck
export type Mods = Record<StatKey, number>;

function addUp(bits: number, genes: number): Mods {
  const sum: Mods = { damage: 0, speed: 0, health: 0, lifespan: 0, fertility: 0, work: 0, learn: 0, rule: 0, diplomacy: 0, happy: 0, aura: 0, luck: 0 };
  for (let t = 0; t < TRAIT_COUNT; t++) {
    if ((bits & (1 << t)) === 0) continue;
    const fx = TRAITS[t].effects;
    (Object.keys(fx) as StatKey[]).forEach((k) => {
      sum[k] += fx[k] as number;
    });
  }
  // a harmful gene dulls the effect of all the others
  const dull = 1 - GENES[GENE.HARMFUL].steps[(genes >> (2 * GENE.HARMFUL)) & 3] / 100;
  for (let g = 0; g < GENE.MUTAGENIC; g++) {
    const stat = GENES[g].stat;
    if (stat !== null) sum[stat] += GENES[g].steps[(genes >> (2 * g)) & 3] * dull;
  }
  const out: Mods = { damage: 1, speed: 1, health: 1, lifespan: 1, fertility: 1, work: 1, learn: 1, rule: 1, diplomacy: 1, happy: 0, aura: 0, luck: 0 };
  (Object.keys(out) as StatKey[]).forEach((k) => {
    const lim = STAT_LIMITS[k];
    const v = PERCENT_STATS.indexOf(k) >= 0 ? 1 + sum[k] / 100 : sum[k];
    out[k] = Math.max(lim[0], Math.min(lim[1], v));
  });
  return out;
}

// The sums are kept for every combination of traits and genes that has come up, because the fighting and the walking ask for them again and again. The numbers that come back are shared, so nobody may change them.
const memo = new Map<number, Mods>();

export function modsOf(w: World, i: number): Mods {
  const bits = w.units.traits[i] & ALL_TRAITS;
  const genes = w.units.genes[i];
  const key = bits * 65536 + genes;
  let m = memo.get(key);
  if (!m) {
    if (memo.size > 4000) memo.clear();
    m = addUp(bits, genes);
    memo.set(key, m);
  }
  return m;
}
