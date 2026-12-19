import { KIND, YEAR_SEC, DT, ADULT_AGE, MAX_UNITS } from '../shared/constants';
import { lawsOf } from './laws';
import { addOpinion } from './relations';
import type { World, Kingdom } from './world';

// Culture: names, languages, traits, families, clans, faiths and the cultures of kingdoms. Animals have names, traits and mothers too.
// Almost everything here is worked out from a hash of who or what it is, so it is the same every time and nothing needs saving; it never touches the world's random numbers.
// Only families are remembered while the game runs (who was born to whom), and they are saved with the world (see exportFamilies).
// With the culture law on, a kingdom's culture gives a small bonus and kingdoms of the same faith like each other more than kingdoms of different faiths.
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

// animals have their own names and traits, by kind: sheep, wolf and bear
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

// people are kinds 0 to 3, animals 4 to 6 (boats come after them)
export function isAnimal(kind: number): boolean {
  return kind >= KIND.SHEEP && kind <= KIND.BEAR;
}

function raceOfUnit(w: World, unit: number): number {
  const k = w.units.kingdom[unit];
  if (k >= 0 && w.kingdoms[k]) return w.kingdoms[k].race;
  const kind = w.units.kind[unit];
  return kind < 4 ? kind : 0;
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

export function kingdomFaith(w: World, id: number): Faith {
  return FAITHS[mix(id, w.seed, 1) % FAITHS.length];
}

export function kingdomCulture(w: World, id: number): string {
  return CULTURES[mix(id, w.seed, 2) % CULTURES.length];
}

export function kingdomTongue(w: World, kd: Kingdom): string {
  return DIALECTS[mix(kd.id, w.seed, 3) % DIALECTS.length] + ' ' + TONGUES[kd.race].name;
}

// ---- families and clans ----

interface Family {
  mother: Int32Array;
  father: Int32Array;
  stamp: Int32Array;
  clan: Int8Array;
}

const families = new WeakMap<World, Family>();

function familyOf(w: World): Family {
  let f = families.get(w);
  if (!f) {
    f = { mother: new Int32Array(MAX_UNITS).fill(-1), father: new Int32Array(MAX_UNITS).fill(-1), stamp: new Int32Array(MAX_UNITS), clan: new Int8Array(MAX_UNITS).fill(-1) };
    families.set(w, f);
  }
  return f;
}

// The families of everyone alive, as a list of [unit, mother, father, birth stamp, clan]. Only people and animals that have been seen are listed.
export function exportFamilies(w: World): number[][] {
  const f = familyOf(w);
  const u = w.units;
  const out: number[][] = [];
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && u.kind[i] <= KIND.BEAR && f.stamp[i] !== 0) out.push([i, f.mother[i], f.father[i], f.stamp[i], f.clan[i]]);
  }
  return out;
}

export function importFamilies(w: World, rows: number[][]): void {
  const f: Family = { mother: new Int32Array(MAX_UNITS).fill(-1), father: new Int32Array(MAX_UNITS).fill(-1), stamp: new Int32Array(MAX_UNITS), clan: new Int8Array(MAX_UNITS).fill(-1) };
  for (const r of rows) {
    const i = r[0];
    if (i < 0 || i >= MAX_UNITS) continue;
    f.mother[i] = r[1];
    f.father[i] = r[2];
    f.stamp[i] = r[3];
    f.clan[i] = r[4];
  }
  families.set(w, f);
}

// when a person was born, in ticks; everyone is one year (120 ticks) older every 120 ticks
function birthTick(w: World, i: number): number {
  return Math.round(w.tick - (w.units.age[i] * YEAR_SEC) / DT);
}

// Makes sure the record of this person belongs to them and not to someone who had the same place before; returns true when it is a person seen for the first time.
function fresh(w: World, f: Family, i: number): boolean {
  const bt = birthTick(w, i);
  if (f.stamp[i] !== 0 && Math.abs(f.stamp[i] - bt) <= 6) return false;
  f.stamp[i] = bt === 0 ? 1 : bt;
  f.mother[i] = -1;
  f.father[i] = -1;
  f.clan[i] = -1;
  return true;
}

export function clanOf(w: World, i: number): number {
  const f = familyOf(w);
  fresh(w, f, i);
  if (f.clan[i] < 0) f.clan[i] = mix(i, w.seed, w.units.kingdom[i] + 50) % CLAN_NAMES.length;
  return f.clan[i];
}

function valid(w: World, j: number): boolean {
  return j >= 0 && j < w.units.count && w.units.alive[j] === 1 && w.units.kind[j] <= KIND.BEAR;
}

export function motherOf(w: World, i: number): number {
  const f = familyOf(w);
  return valid(w, f.mother[i]) ? f.mother[i] : -1;
}

export function fatherOf(w: World, i: number): number {
  const f = familyOf(w);
  return valid(w, f.father[i]) ? f.father[i] : -1;
}

// The mother and the father of a person as they were recorded, also when they have died, so that kin can be followed through people who are gone (see lineOf in ruler.ts).
// A parent is born before the child; a number that was given to someone born after the child, once the parent had died, is not the parent, and is left out.
export function parentsOf(w: World, i: number): number[] {
  const f = familyOf(w);
  const out: number[] = [];
  for (const p of [f.mother[i], f.father[i]]) {
    if (p >= 0 && p < MAX_UNITS && f.stamp[p] !== 0 && f.stamp[p] < f.stamp[i]) out.push(p);
  }
  return out;
}

export function childrenOf(w: World, i: number): number {
  const f = familyOf(w);
  const u = w.units;
  let c = 0;
  for (let j = 0; j < u.count; j++) if (u.alive[j] === 1 && u.kind[j] <= KIND.BEAR && (f.mother[j] === i || f.father[j] === i) && f.stamp[j] > f.stamp[i]) c++;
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

// A baby person gets the nearest grown woman who has just given birth as its mother, the nearest grown man of its kingdom as its father, and its father's clan.
// A baby animal gets the nearest grown animal of its kind as its mother.
function assignParents(w: World, f: Family, i: number): void {
  const u = w.units;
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
    f.mother[i] = best;
    return;
  }
  let mom = -1;
  let md = 3 * 3;
  let dad = -1;
  let dd = 14 * 14;
  for (let j = 0; j < u.count; j++) {
    if (j === i || u.alive[j] !== 1 || u.kind[j] > KIND.DWARF || u.kingdom[j] !== u.kingdom[i] || u.age[j] < ADULT_AGE) continue;
    const d = (u.x[j] - u.x[i]) * (u.x[j] - u.x[i]) + (u.y[j] - u.y[i]) * (u.y[j] - u.y[i]);
    if (u.sex[j] === 1 && u.ty[j] > 45 && d < md) {
      md = d;
      mom = j;
    } else if (u.sex[j] === 0 && d < dd) {
      dd = d;
      dad = j;
    }
  }
  f.mother[i] = mom;
  f.father[i] = dad;
  const parent = dad >= 0 ? dad : mom;
  if (parent >= 0) f.clan[i] = clanOf(w, parent);
}

// Called every second of game time: finds the babies that were just born and gives them parents; with the culture law on, shared and different faiths change what kingdoms think of each other.
export function updateCulture(w: World): void {
  const u = w.units;
  const f = familyOf(w);
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] !== 1 || u.kind[i] > KIND.BEAR) continue;
    if (fresh(w, f, i) && u.age[i] < 1.5 && (u.kingdom[i] >= 0 || isAnimal(u.kind[i]))) assignParents(w, f, i);
  }
  if (!lawsOf(w).culture || w.tick % 100 !== 0) return;
  const K = w.kingdoms.length;
  for (let a = 0; a < K; a++) {
    const ka = w.kingdoms[a];
    if (!ka.alive) continue;
    for (let b = a + 1; b < K; b++) {
      const kb = w.kingdoms[b];
      if (!kb.alive || Math.hypot(ka.cx - kb.cx, ka.cy - kb.cy) >= 70) continue;
      addOpinion(w, a, b, kingdomFaith(w, a) === kingdomFaith(w, b) ? 0.5 : -0.3);
    }
  }
}

// ---- moods ----

export function moodScore(w: World, i: number): number {
  const u = w.units;
  const k = u.kingdom[i];
  let m = k >= 0 && w.kingdoms[k] && w.kingdoms[k].alive ? w.kingdoms[k].popularity : 50;
  m -= u.hunger[i] * 0.3;
  const traits = personTraits(w, i);
  if (traits.indexOf('kind') >= 0 || traits.indexOf('hardy') >= 0) m += 5;
  if (traits.indexOf('greedy') >= 0 || traits.indexOf('lazy') >= 0 || traits.indexOf('timid') >= 0) m -= 5;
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
