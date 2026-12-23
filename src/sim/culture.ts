import { KIND, YEAR_SEC, DT, ADULT_AGE, MAX_UNITS } from '../shared/constants';
import { isAnimal, isBoat, isPerson } from '../shared/creatures';
import { BX } from '../shared/buildings';
import { TRAIT, TRAITS } from '../shared/traits';
import { lawsOf } from './laws';
import { addOpinion } from './relations';
import { inheritFrom, giveTrait, modsOf, hasTrait } from './traits';
import { record } from './chronicle';
import { kingdomOf } from './kingdoms';
import { queryNear } from './world';
import type { World, Kingdom } from './world';

// Culture: names, languages, traits, families, clans, faiths and the cultures of kingdoms. Animals have names, traits and mothers too.
// Almost everything here is worked out from a hash of who or what it is, so it is the same every time and nothing needs saving; it never touches the world's random numbers.
// Only families are remembered while the game runs (who was born to whom, and who is married to whom), and they are saved with the world (see exportFamilies).
// With the culture law on, a kingdom's culture gives a small bonus and kingdoms of the same faith like each other more than kingdoms of different faiths.
// The faith, the culture and the dialect belong to the KINGDOM (see kingdoms.ts), not to a single village: they are worked out from the number of the kingdom, so a village that was founded by another
// village, or that joined a kingdom, shares them with the rest of it. A village that has no kingdom number of its own is a kingdom of one.
function mix(a: number, b: number, c: number): number {
  let h = Math.imul(a + 1, 2654435761) ^ Math.imul(b | 0, 2246822519) ^ Math.imul(c + 7, 374761393);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  return h >>> 0;
}

export interface Faith {
  name: string;
  god: string;
}

export const FAITHS: Faith[] = [
  { name: 'Sun Faith', god: 'the Sun Father' },
  { name: 'Moon Cult', god: 'the Silver Lady' },
  { name: 'Old Gods', god: 'the Seven Old Ones' },
  { name: 'Earth Mother', god: 'the Mother of Soil' },
  { name: 'Storm Pantheon', god: 'the Thunderer' },
  { name: 'Ancestor Worship', god: 'the Ancestors' },
];

export const CULTURES = ['martial', 'scholarly', 'mercantile', 'pious'];

export const TRAIT_NAMES = ['brave', 'timid', 'kind', 'greedy', 'clever', 'strong', 'lazy', 'hardy'];

// animals have their own names and traits, by kind: one list of names for each animal, in the order of the animals in the table of creatures (a test keeps them in step)
export const ANIMAL_TRAITS = ['gentle', 'skittish', 'bold', 'greedy', 'lazy', 'swift', 'curious', 'stubborn'];
export const ANIMAL_NAMES: string[][] = [
  ['Woolly', 'Daisy', 'Clover', 'Biscuit', 'Puff', 'Maple', 'Nibbles', 'Fleece'],
  ['Fang', 'Shadow', 'Ash', 'Storm', 'Ember', 'Gale', 'Howl', 'Flint'],
  ['Bruno', 'Moss', 'Bramble', 'Grizz', 'Honey', 'Boulder', 'Thistle', 'Rumble'],
];

export const CLAN_NAMES = ['Ironhand', 'Oakshield', 'Stormcrow', 'Redfox', 'Greyhorn', 'Brightwater', 'Stonefist', 'Ashwood', 'Goldmane', 'Nightbloom', 'Hawkeye', 'Thornwall'];

interface Tongue {
  name: string;
  first: string[];
  last: string[];
}

// one language for each race
const TONGUES: Tongue[] = [
  { name: 'Valric', first: ['Al', 'Bran', 'Cor', 'Dun', 'El', 'Fen', 'Gar', 'Hal'], last: ['an', 'ard', 'bert', 'dric', 'el', 'gar', 'ian', 'mund'] },
  { name: 'Sylvan', first: ['Ae', 'Il', 'Lir', 'Ny', 'Thal', 'Eri', 'Cael', 'Sael'], last: ['wen', 'iel', 'ael', 'ith', 'ara', 'ion', 'ys', 'ora'] },
  { name: 'Grakk', first: ['Gr', 'Zug', 'Mok', 'Thr', 'Ur', 'Krag', 'Bol', 'Dro'], last: ['ak', 'ug', 'osh', 'ark', 'uk', 'ash', 'og', 'uz'] },
  { name: 'Khazic', first: ['Bal', 'Dur', 'Thor', 'Gim', 'Nor', 'Bof', 'Kil', 'Dwal'], last: ['in', 'ur', 'li', 'rim', 'din', 'grim', 'bur', 'ek'] },
];
const DIALECTS = ['Northern', 'Southern', 'Eastern', 'Western'];

// whether the kind is an animal (see creatures.ts; the families and names of animals are kept here)
export { isAnimal };

function raceOfUnit(w: World, unit: number): number {
  const k = w.units.kingdom[unit];
  if (k >= 0 && w.kingdoms[k]) return w.kingdoms[k].race;
  const kind = w.units.kind[unit];
  return isPerson(kind) ? kind : 0;
}

// the name of a person, in the language of their race, or of an animal from the names of its kind; it is worked out from the name seed that stays with the person (see Units.nameSeed in world.ts)
export function personName(w: World, unit: number): string {
  const h = mix(w.units.nameSeed[unit], w.seed, w.units.look[unit] + 17);
  const kind = w.units.kind[unit];
  if (isAnimal(kind)) {
    const names = ANIMAL_NAMES[kind - KIND.SHEEP];
    return names[h % names.length];
  }
  const t = TONGUES[raceOfUnit(w, unit)];
  return t.first[h % t.first.length] + t.last[(h >>> 8) % t.last.length];
}

export function personTraits(w: World, unit: number): string[] {
  const h = mix(unit, w.seed, w.units.look[unit] + 31);
  const list = isAnimal(w.units.kind[unit]) ? ANIMAL_TRAITS : TRAIT_NAMES;
  const a = h % list.length;
  const b = (a + 1 + ((h >>> 8) % (list.length - 1))) % list.length;
  return [list[a], list[b]];
}

// The faith of a kingdom, given the number of a village or of the kingdom: every village of a kingdom has the faith of the kingdom.
export function kingdomFaith(w: World, id: number): Faith {
  return FAITHS[mix(kingdomOf(w, id), w.seed, 1) % FAITHS.length];
}

// the culture of a kingdom (and so of all its villages)
export function kingdomCulture(w: World, id: number): string {
  return CULTURES[mix(kingdomOf(w, id), w.seed, 2) % CULTURES.length];
}

// the language of a village: the language of its race, in the dialect of its kingdom
export function kingdomTongue(w: World, kd: Kingdom): string {
  return DIALECTS[mix(kingdomOf(w, kd.id), w.seed, 3) % DIALECTS.length] + ' ' + TONGUES[kd.race].name;
}

// ---- life events ----

// Whether a thing with this chance happens to this person at this moment. It is worked out from the person's number and the tick, so it never touches the random numbers of the world.
// Different things use different salts, so they do not happen to the same people at the same moments.
export function chanceOf(w: World, i: number, salt: number, p: number): boolean {
  return mix(w.units.pid[i], w.seed, (salt * 7919) ^ w.tick) / 4294967296 < p;
}

// A person takes on a trait because of something that happened to them (a person who held the opposite trait loses it). The chronicle says so. Returns false when they had the trait already.
export function gainTrait(w: World, i: number, t: number, why: string): boolean {
  if (!giveTrait(w, i, t)) return false;
  record(w, 'life', personName(w, i) + ' became ' + TRAITS[t].name.toLowerCase() + ' ' + why, w.units.kingdom[i], w.units.pid[i], 0, false);
  return true;
}

// ---- families and clans ----
// Who was born to whom is kept by person number (see Units.pid in world.ts), so it does not matter when the place of someone in the list of units is used again.
// The kin record of a person is [mother's number, father's number, tick of birth]; a number of 0 means nobody is known. The record stays after the person has died,
// for as long as someone alive is within four generations of them (see pruneKin), so that kin can be followed through the dead (see lineOf in succession.ts).

interface Family {
  // the person number whose record this place in the list holds; when it is not the number of whoever stands there now, the record belongs to someone else and is started again
  owner: Int32Array;
  clan: Int8Array;
}

const KIN_DEPTH = 4;

const families = new WeakMap<World, Family>();
const kinMaps = new WeakMap<World, Map<number, number[]>>();
// who is married to whom, by person number, both ways round
const spouseMaps = new WeakMap<World, Map<number, number>>();

function newFamily(): Family {
  return { owner: new Int32Array(MAX_UNITS), clan: new Int8Array(MAX_UNITS).fill(-1) };
}

function familyOf(w: World): Family {
  let f = families.get(w);
  if (!f) {
    f = newFamily();
    families.set(w, f);
  }
  return f;
}

function kinOf(w: World): Map<number, number[]> {
  let m = kinMaps.get(w);
  if (!m) {
    m = new Map<number, number[]>();
    kinMaps.set(w, m);
  }
  return m;
}

function spousesOf(w: World): Map<number, number> {
  let m = spouseMaps.get(w);
  if (!m) {
    m = new Map<number, number>();
    spouseMaps.set(w, m);
  }
  return m;
}

// the place in the list of the living person with this number, or -1
function slotOf(w: World, pid: number): number {
  const u = w.units;
  if (pid <= 0) return -1;
  for (let j = 0; j < u.count; j++) if (u.alive[j] === 1 && u.pid[j] === pid) return j;
  return -1;
}

function livingSlot(w: World, pid: number): number {
  const j = slotOf(w, pid);
  return j >= 0 && !isBoat(w.units.kind[j]) ? j : -1;
}

interface FamilySave {
  v: 2;
  // [place in the list, person number, clan] of every person whose family is known
  seen: number[][];
  // [person number, mother's number, father's number, tick of birth]
  kin: number[][];
  // [person number, person number] of every married couple whose two are alive; a save from before marriages has none
  marriages?: number[][];
}

// The families of the world, to be saved. Only people and animals that have been seen are listed, and the kin records of the dead who are still needed.
export function exportFamilies(w: World): FamilySave {
  const f = familyOf(w);
  const u = w.units;
  const seen: number[][] = [];
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && !isBoat(u.kind[i]) && u.pid[i] !== 0 && f.owner[i] === u.pid[i]) seen.push([i, u.pid[i], f.clan[i]]);
  }
  const kin: number[][] = [];
  kinOf(w).forEach((v, pid) => kin.push([pid, v[0], v[1], v[2]]));
  const marriages: number[][] = [];
  spousesOf(w).forEach((b, a) => {
    if (a < b && slotOf(w, a) >= 0 && slotOf(w, b) >= 0) marriages.push([a, b]);
  });
  return { v: 2, seen, kin, marriages };
}

// A save from before person numbers has a list of [place, mother's place, father's place, tick of birth, clan] for the living only. A parent is kept when that person is alive
// and was born before the child; every other parent is left unknown.
export function importFamilies(w: World, data: FamilySave | number[][]): void {
  const f = newFamily();
  const kin = new Map<number, number[]>();
  const wed = new Map<number, number>();
  const u = w.units;
  if (Array.isArray(data)) {
    const born = new Map<number, number>();
    for (const r of data) born.set(r[0], r[3]);
    for (const r of data) {
      const i = r[0];
      if (i < 0 || i >= u.count || u.alive[i] !== 1) continue;
      f.owner[i] = u.pid[i];
      f.clan[i] = r[4];
      const parents = [0, 0];
      [r[1], r[2]].forEach((p, n) => {
        const b = born.get(p);
        if (p >= 0 && p < u.count && u.alive[p] === 1 && b !== undefined && b < r[3]) parents[n] = u.pid[p];
      });
      if (parents[0] !== 0 || parents[1] !== 0) kin.set(u.pid[i], [parents[0], parents[1], r[3]]);
    }
  } else {
    for (const r of data.seen) {
      const i = r[0];
      if (i < 0 || i >= u.count || u.pid[i] !== r[1]) continue;
      f.owner[i] = r[1];
      f.clan[i] = r[2];
    }
    for (const r of data.kin) kin.set(r[0], [r[1], r[2], r[3]]);
    if (data.marriages) {
      for (const r of data.marriages) {
        wed.set(r[0], r[1]);
        wed.set(r[1], r[0]);
      }
    }
  }
  families.set(w, f);
  kinMaps.set(w, kin);
  spouseMaps.set(w, wed);
}

// when a person was born, in ticks; everyone is one year (120 ticks) older every 120 ticks
function birthTick(w: World, i: number): number {
  return Math.round(w.tick - (w.units.age[i] * YEAR_SEC) / DT);
}

// Makes sure the record of this place belongs to whoever stands there now and not to someone who had the same place before; returns true when it is a person seen for the first time.
function fresh(w: World, f: Family, i: number): boolean {
  const pid = w.units.pid[i];
  if (f.owner[i] === pid) return false;
  f.owner[i] = pid;
  f.clan[i] = -1;
  return true;
}

export function clanOf(w: World, i: number): number {
  const f = familyOf(w);
  fresh(w, f, i);
  if (f.clan[i] < 0) f.clan[i] = mix(i, w.seed, w.units.kingdom[i] + 50) % CLAN_NAMES.length;
  return f.clan[i];
}

export function motherOf(w: World, i: number): number {
  const k = kinOf(w).get(w.units.pid[i]);
  return k ? livingSlot(w, k[0]) : -1;
}

export function fatherOf(w: World, i: number): number {
  const k = kinOf(w).get(w.units.pid[i]);
  return k ? livingSlot(w, k[1]) : -1;
}

// the place in the list of the living husband or wife of this person, or -1 (animals are never married)
export function spouseOf(w: World, i: number): number {
  const s = spousesOf(w).get(w.units.pid[i]);
  return s === undefined ? -1 : livingSlot(w, s);
}

// The numbers of the mother and the father of the person with this number, as they were recorded, also when they have died, so that kin can be followed through people who are gone (see lineOf in succession.ts).
export function parentsOf(w: World, pid: number): number[] {
  const k = kinOf(w).get(pid);
  const out: number[] = [];
  if (k) for (const p of [k[0], k[1]]) if (p > 0) out.push(p);
  return out;
}

export function childrenOf(w: World, i: number): number {
  const kin = kinOf(w);
  const u = w.units;
  const pid = u.pid[i];
  let c = 0;
  for (let j = 0; j < u.count; j++) {
    if (u.alive[j] !== 1 || isBoat(u.kind[j])) continue;
    const k = kin.get(u.pid[j]);
    if (k && (k[0] === pid || k[1] === pid)) c++;
  }
  return c;
}

// the animals of the same kind within a few tiles, the one asked about not counted
export function herdAround(w: World, i: number, radius: number): number {
  const u = w.units;
  let c = 0;
  for (let j = 0; j < u.count; j++) {
    if (j !== i && u.alive[j] === 1 && u.kind[j] === u.kind[i] && Math.hypot(u.x[j] - u.x[i], u.y[j] - u.y[i]) <= radius) c++;
  }
  return c;
}

// A baby person gets the nearest grown woman who has just given birth as its mother, the husband of the mother as its father (or, when she has none, the nearest grown man of its kingdom), and its father's clan;
// its genes and traits come from them (see inheritFrom in traits.ts). A baby animal gets the nearest grown animal of its kind as its mother.
function assignParents(w: World, f: Family, i: number): void {
  const u = w.units;
  const kin = kinOf(w);
  if (isAnimal(u.kind[i])) {
    let best = -1;
    let bd = 3 * 3;
    for (let j = 0; j < u.count; j++) {
      if (j === i || u.alive[j] !== 1 || u.kind[j] !== u.kind[i] || u.age[j] < 1.5) continue;
      const d = (u.x[j] - u.x[i]) * (u.x[j] - u.x[i]) + (u.y[j] - u.y[i]) * (u.y[j] - u.y[i]);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    if (best >= 0) kin.set(u.pid[i], [u.pid[best], 0, birthTick(w, i)]);
    return;
  }
  let mom = -1;
  let md = 3 * 3;
  let dad = -1;
  let dd = 14 * 14;
  for (let j = 0; j < u.count; j++) {
    if (j === i || u.alive[j] !== 1 || !isPerson(u.kind[j]) || u.kingdom[j] !== u.kingdom[i] || u.age[j] < ADULT_AGE) continue;
    const d = (u.x[j] - u.x[i]) * (u.x[j] - u.x[i]) + (u.y[j] - u.y[i]) * (u.y[j] - u.y[i]);
    if (u.sex[j] === 1 && u.ty[j] > 45 && d < md) {
      md = d;
      mom = j;
    } else if (u.sex[j] === 0 && d < dd) {
      dd = d;
      dad = j;
    }
  }
  // a married mother's child is her husband's child, wherever he stands
  if (mom >= 0) {
    const husband = spouseOf(w, mom);
    if (husband >= 0 && u.kingdom[husband] === u.kingdom[i]) dad = husband;
  }
  if (mom >= 0 || dad >= 0) {
    kin.set(u.pid[i], [mom >= 0 ? u.pid[mom] : 0, dad >= 0 ? u.pid[dad] : 0, birthTick(w, i)]);
    inheritFrom(w, i, mom, dad);
  }
  const parent = dad >= 0 ? dad : mom;
  if (parent >= 0) f.clan[i] = clanOf(w, parent);
}

// The death of a child is felt by the parents who are alive: a grieving parent may turn to faith.
function mourn(w: World, i: number): void {
  const k = kinOf(w).get(w.units.pid[i]);
  if (!k) return;
  for (const p of [k[0], k[1]]) {
    const j = livingSlot(w, p);
    if (j >= 0 && isPerson(w.units.kind[j]) && chanceOf(w, j, 13, 0.25)) gainTrait(w, j, TRAIT.PIOUS, 'in grief for a lost child');
  }
}

// Lets go of the kin records of the dead whom nobody alive is within four generations of. The records of the living are always kept.
function pruneKin(w: World): void {
  const kin = kinOf(w);
  if (kin.size === 0) return;
  const u = w.units;
  const keep = new Set<number>();
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || isBoat(u.kind[i]) || u.pid[i] === 0) continue;
    const mine = new Set<number>([u.pid[i]]);
    let frontier = [u.pid[i]];
    for (let g = 0; g < KIN_DEPTH; g++) {
      const next: number[] = [];
      for (const p of frontier) {
        for (const q of parentsOf(w, p)) {
          if (!mine.has(q)) {
            mine.add(q);
            next.push(q);
          }
        }
      }
      frontier = next;
    }
    mine.forEach((p) => keep.add(p));
  }
  const drop: number[] = [];
  kin.forEach((_v, p) => {
    if (!keep.has(p)) drop.push(p);
  });
  for (const p of drop) kin.delete(p);
}

// ---- marriage ----
// Every ten seconds of game time a grown woman who is not married has this chance to marry the nearest unmarried grown man of her village and race within this many tiles,
// unless they are too close: a parent and a child, a grandparent and a grandchild, and two who share a mother or a father (brothers and sisters, whole or half) may not marry. Cousins may.
// A couple stays together until one of them dies, and then the one who is left may marry again. It is worked out from hashes (see chanceOf), so it never touches the random numbers of the world.
// The men near her are found with the grid of the units, which is made again every tick (see rebuildGrid in world.ts). A wife takes the clan of her husband, as their children do.
const MARRY_CHANCE = 0.15;
const MARRY_RANGE = 12;

// a person and the people they come from, up to this many generations up
function lineage(w: World, pid: number, depth: number): Set<number> {
  const s = new Set<number>([pid]);
  let frontier = [pid];
  for (let g = 0; g < depth; g++) {
    const next: number[] = [];
    for (const p of frontier) {
      for (const q of parentsOf(w, p)) {
        if (!s.has(q)) {
          s.add(q);
          next.push(q);
        }
      }
    }
    frontier = next;
  }
  return s;
}

// too close to marry: one comes from the other (a child, a grandchild), or they have a parent in common
function tooClose(w: World, a: number, b: number): boolean {
  if (lineage(w, a, 2).has(b) || lineage(w, b, 2).has(a)) return true;
  const x = lineage(w, a, 1);
  const y = lineage(w, b, 1);
  let hit = false;
  x.forEach((p) => {
    if (y.has(p)) hit = true;
  });
  return hit;
}

function marry(w: World): void {
  const u = w.units;
  const wed = spousesOf(w);
  // a couple is parted by death
  const parted: number[] = [];
  wed.forEach((b, a) => {
    if (slotOf(w, a) < 0 || slotOf(w, b) < 0) parted.push(a);
  });
  for (const a of parted) {
    const b = wed.get(a);
    wed.delete(a);
    if (b !== undefined) wed.delete(b);
  }
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || !isPerson(u.kind[i]) || u.sex[i] !== 1 || u.age[i] < ADULT_AGE || u.kingdom[i] < 0 || wed.has(u.pid[i])) continue;
    if (!chanceOf(w, i, 29, MARRY_CHANCE)) continue;
    let best = -1;
    let bd = MARRY_RANGE * MARRY_RANGE;
    queryNear(w, u.x[i], u.y[i], MARRY_RANGE, (j: number) => {
      if (j === i || u.alive[j] !== 1 || u.kind[j] !== u.kind[i] || u.sex[j] !== 0 || u.age[j] < ADULT_AGE || u.kingdom[j] !== u.kingdom[i] || wed.has(u.pid[j])) return;
      const d = (u.x[j] - u.x[i]) * (u.x[j] - u.x[i]) + (u.y[j] - u.y[i]) * (u.y[j] - u.y[i]);
      if (d < bd && !tooClose(w, u.pid[i], u.pid[j])) {
        bd = d;
        best = j;
      }
    });
    if (best < 0) continue;
    wed.set(u.pid[i], u.pid[best]);
    wed.set(u.pid[best], u.pid[i]);
    // the wife takes the clan of her husband
    const family = familyOf(w);
    clanOf(w, i);
    family.clan[i] = clanOf(w, best);
    record(w, 'life', personName(w, best) + ' and ' + personName(w, i) + ' were married', u.kingdom[i], u.pid[i], 0, false);
  }
}

// Called every second of game time: finds the babies that were just born and gives them parents, notices the children who have died since the last second, and lets the starving harden;
// every ten seconds people marry; with the culture law on, shared and different faiths change what kingdoms think of each other (two villages of one kingdom share a faith and are left out, they are allies already).
export function updateCulture(w: World): void {
  const u = w.units;
  const f = familyOf(w);
  for (let i = 0; i < u.count; i++) {
    if (isBoat(u.kind[i])) continue;
    if (u.alive[i] !== 1) {
      // someone who has died since the last second (a place that was used again by someone new before this second is not noticed)
      if (f.owner[i] !== 0) {
        if (f.owner[i] === u.pid[i] && isPerson(u.kind[i]) && u.age[i] < ADULT_AGE) mourn(w, i);
        f.owner[i] = 0;
      }
      continue;
    }
    if (fresh(w, f, i) && u.age[i] < 1.5 && (u.kingdom[i] >= 0 || isAnimal(u.kind[i]))) assignParents(w, f, i);
    // a person who is starving may be hardened by it
    if (isPerson(u.kind[i]) && u.hunger[i] > 75 && chanceOf(w, i, 17, 0.01)) gainTrait(w, i, TRAIT.TOUGH, 'after surviving a famine');
  }
  if (w.tick % 100 === 0) marry(w);
  // every two minutes of game time
  if (w.tick % 1200 === 0) pruneKin(w);
  if (!lawsOf(w).culture || w.tick % 100 !== 0) return;
  const K = w.kingdoms.length;
  for (let a = 0; a < K; a++) {
    const ka = w.kingdoms[a];
    if (!ka.alive) continue;
    for (let b = a + 1; b < K; b++) {
      const kb = w.kingdoms[b];
      if (!kb.alive || Math.hypot(ka.cx - kb.cx, ka.cy - kb.cy) >= 70) continue;
      if (kingdomOf(w, a) === kingdomOf(w, b)) continue;
      addOpinion(w, a, b, kingdomFaith(w, a) === kingdomFaith(w, b) ? 0.5 : -0.3);
    }
  }
}

// ---- moods ----

// how many points of mood a pious person gets in a village with a temple (the village total counts the same, see HOLY_HAPPY in industry.ts)
export const HOLY_MOOD = 4;

// whether the village has a finished temple (the same test as builtCounts in industry.ts)
function hasTemple(w: World, kd: Kingdom): boolean {
  for (const p of kd.plan) {
    if (p.t === BX.TEMPLE && p.st === 2 && (p.v & 3) === 0 && w.bld[p.y * w.size + p.x] === BX.TEMPLE) return true;
  }
  return false;
}

// how happy a person is: the popularity of their kingdom, less their hunger, and the happiness of their own traits and genes (see modsOf in traits.ts); a pious person in a village with a temple is happier still
export function moodScore(w: World, i: number): number {
  const u = w.units;
  const k = u.kingdom[i];
  let m = k >= 0 && w.kingdoms[k] && w.kingdoms[k].alive ? w.kingdoms[k].popularity : 50;
  m -= u.hunger[i] * 0.3;
  const traits = personTraits(w, i);
  if (traits.indexOf('kind') >= 0 || traits.indexOf('hardy') >= 0) m += 5;
  if (traits.indexOf('greedy') >= 0 || traits.indexOf('lazy') >= 0 || traits.indexOf('timid') >= 0) m -= 5;
  if (isPerson(u.kind[i])) {
    m += modsOf(w, i).happy;
    if (k >= 0 && w.kingdoms[k] && hasTrait(w, i, TRAIT.PIOUS) && hasTemple(w, w.kingdoms[k])) m += HOLY_MOOD;
  }
  return m;
}

export function moodWord(w: World, i: number): string {
  if (w.units.hunger[i] > 75) return 'Starving';
  const m = moodScore(w, i);
  return m >= 70 ? 'Joyful' : m >= 50 ? 'Content' : m >= 30 ? 'Uneasy' : 'Miserable';
}

// ---- what a kingdom's culture is worth (only with the culture law on) ----
export const PIOUS_BONUS = 3;
export const SCHOLAR_FOOD = 0.003;
export const TRADER_GOODS = 0.002;
export const WARRIOR_GOODS = 0.0015;

// Gives a kingdom what its culture is worth for this second and returns the change in popularity.
export function cultureEffects(w: World, kd: Kingdom): number {
  const c = kingdomCulture(w, kd.id);
  if (c === 'pious') return PIOUS_BONUS;
  if (c === 'scholarly') kd.food += kd.pop * SCHOLAR_FOOD;
  else if (c === 'mercantile') {
    kd.wood += kd.pop * TRADER_GOODS;
    kd.stone += kd.pop * TRADER_GOODS;
  } else {
    kd.wood += kd.pop * WARRIOR_GOODS;
    kd.stone += kd.pop * WARRIOR_GOODS;
  }
  return 0;
}
