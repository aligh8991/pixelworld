import { ADULT_AGE, KIND } from '../shared/constants';
import { pushEvent } from './world';
import type { World } from './world';

// Every kingdom has one ruler: its oldest grown-up. When the ruler dies, the oldest of the rest takes over, and the history says so.
// A ruler has a trait. With the rulers law on (see court.ts) the trait shapes the kingdom's economy: a wise ruler makes more food, an industrious one more wood and stone,
// a greedy one taxes the people heavily and a kind one lightly. Rulers are not saved with the world: after loading, the oldest grown-ups are crowned again.
export type Trait = 'wise' | 'industrious' | 'greedy' | 'kind';
export const TRAITS: Trait[] = ['wise', 'industrious', 'greedy', 'kind'];

export interface Ruler {
  unit: number;
  name: string;
  trait: Trait;
  crowned: number;
}

const byWorld = new WeakMap<World, Map<number, Ruler>>();

const FIRST = ['Al', 'Bran', 'Cor', 'Dun', 'El', 'Fen', 'Gar', 'Hal', 'Ira', 'Jor', 'Kel', 'Lor', 'Mar', 'Nor', 'Ost', 'Per', 'Quin', 'Ras', 'Sel', 'Tor', 'Ulf', 'Val', 'Wen', 'Yor', 'Zan'];
const LAST = ['an', 'ard', 'bert', 'dric', 'el', 'gar', 'ian', 'mund', 'na', 'o', 'ric', 'sa', 'thos', 'wyn', 'a', 'ys'];

function rulersOf(w: World): Map<number, Ruler> {
  let m = byWorld.get(w);
  if (!m) {
    m = new Map<number, Ruler>();
    byWorld.set(w, m);
  }
  return m;
}

function mixed(w: World, unit: number, salt: number): number {
  let h = Math.imul(unit + 1, 2654435761) ^ Math.imul(w.seed | 0, 2246822519) ^ Math.imul(w.units.look[unit] + salt, 374761393);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  return h >>> 0;
}

// a name for a ruler from a hash of who they are, not from the world's random numbers
export function rulerName(w: World, unit: number): string {
  const u = mixed(w, unit, 17);
  return FIRST[u % FIRST.length] + LAST[(u >>> 8) % LAST.length];
}

// the trait of a ruler, from a hash as well
export function traitFor(w: World, unit: number): Trait {
  return TRAITS[mixed(w, unit, 91) % TRAITS.length];
}

// the title of a ruler, by the race of the kingdom and whether the ruler is a man or a woman
export function rulerTitle(race: number, woman: boolean): string {
  if (race === KIND.ELF) return woman ? 'High Lady' : 'High Lord';
  if (race === KIND.ORC) return 'Warchief';
  if (race === KIND.DWARF) return 'Thane';
  return woman ? 'Queen' : 'King';
}

// the ruler of a kingdom, or undefined when it has none
export function rulerOf(w: World, kingdom: number): Ruler | undefined {
  const r = rulersOf(w).get(kingdom);
  if (!r) return undefined;
  const u = w.units;
  return u.alive[r.unit] === 1 && u.kingdom[r.unit] === kingdom ? r : undefined;
}

// the kingdom a person rules, or -1
export function rulesKingdom(w: World, unit: number): number {
  let found = -1;
  rulersOf(w).forEach((r, k) => {
    if (r.unit === unit && w.units.alive[unit] === 1 && w.units.kingdom[unit] === k) found = k;
  });
  return found;
}

export function rulerLine(w: World, kingdom: number): string {
  const r = rulerOf(w, kingdom);
  if (!r) return '';
  const kd = w.kingdoms[kingdom];
  return 'Ruler: ' + rulerTitle(kd.race, w.units.sex[r.unit] === 1) + ' ' + r.name + ', age ' + Math.floor(w.units.age[r.unit]) + ', ' + r.trait;
}

// Called every second of game time. It never touches the random numbers.
export function updateRulers(w: World): void {
  if (w.kingdoms.length === 0) return;
  const rulers = rulersOf(w);
  const u = w.units;
  // the oldest grown-up of every kingdom
  const best = new Map<number, number>();
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0 || u.kind[i] >= 4 || u.kingdom[i] < 0 || u.age[i] < ADULT_AGE) continue;
    const k = u.kingdom[i];
    const cur = best.get(k);
    if (cur === undefined || u.age[i] > u.age[cur]) best.set(k, i);
  }
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    const old = rulers.get(kd.id);
    if (old && u.alive[old.unit] === 1 && u.kingdom[old.unit] === kd.id) continue;
    if (old) {
      pushEvent(w, 'ruler', rulerTitle(kd.race, u.sex[old.unit] === 1) + ' ' + old.name + ' of ' + kd.name + ' has died', kd.cx, kd.cy, kd.id);
      rulers.delete(kd.id);
    }
    const heir = best.get(kd.id);
    if (heir === undefined) continue;
    const r: Ruler = { unit: heir, name: rulerName(w, heir), trait: traitFor(w, heir), crowned: w.tick };
    rulers.set(kd.id, r);
    pushEvent(w, 'ruler', rulerTitle(kd.race, u.sex[heir] === 1) + ' ' + r.name + ' now rules ' + kd.name, kd.cx, kd.cy, kd.id);
  }
}
