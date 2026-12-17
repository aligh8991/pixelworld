import { ADULT_AGE, KIND } from '../shared/constants';
import { FX } from '../shared/fx';
import { pushEvent } from './world';
import type { World } from './world';
import { pushFx } from './fx';
import { personName } from './culture';

// Every kingdom has one ruler: its oldest grown-up. When the ruler dies, the oldest of the rest takes over, and the history says so; the screen shows a golden flash where the new ruler stands.
// A ruler has a trait. With the rulers law on (see court.ts) the trait shapes the kingdom's economy: a wise ruler makes more food, an industrious one more wood and stone,
// a greedy one taxes the people heavily and a kind one lightly. Rulers are saved with the world (see extras.ts).
export type Trait = 'wise' | 'industrious' | 'greedy' | 'kind';
export const TRAITS: Trait[] = ['wise', 'industrious', 'greedy', 'kind'];

export interface Ruler {
  unit: number;
  name: string;
  trait: Trait;
  crowned: number;
}

const byWorld = new WeakMap<World, Map<number, Ruler>>();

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

// a ruler has the name everyone knows them by (see culture.ts)
export function rulerName(w: World, unit: number): string {
  return personName(w, unit);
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
    // the crowning is shown on the map as a golden flash where the new ruler stands
    pushFx(w, FX.CROWN, u.x[heir], u.y[heir], kd.color, 0);
  }
}

// the rulers as a list, one for each kingdom that has one
export interface RulerRecord {
  kingdom: number;
  unit: number;
  name: string;
  trait: Trait;
  crowned: number;
}

export function exportRulers(w: World): RulerRecord[] {
  const out: RulerRecord[] = [];
  rulersOf(w).forEach((r, k) => out.push({ kingdom: k, unit: r.unit, name: r.name, trait: r.trait, crowned: r.crowned }));
  return out;
}

export function importRulers(w: World, list: RulerRecord[]): void {
  const m = rulersOf(w);
  m.clear();
  for (const r of list) m.set(r.kingdom, { unit: r.unit, name: r.name, trait: r.trait, crowned: r.crowned });
}
