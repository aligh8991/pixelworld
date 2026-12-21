import { ADULT_AGE, KIND } from '../shared/constants';
import { FX } from '../shared/fx';
import { TRAIT } from '../shared/traits';
import { pushEvent } from './world';
import type { World } from './world';
import { pushFx } from './fx';
import { personName, gainTrait, chanceOf } from './culture';
import { kingdomOf, capitalOf } from './kingdoms';
import { noteLine, takeHeir, bringToCapital } from './succession';
import { hasTrait } from './traits';

// Every kingdom has one ruler, who lives in its capital. Every village has a mayor, the oldest grown-up of the village after the ruler.
// The crown is hereditary (see succession.ts): the ruler's own children come first, then the nearest kin; only a ruler with no kin at all is followed by a grown-up of the capital:
// an ambitious one, who seeks the crown, if there is one, otherwise the oldest.
// The history says which it was. The first ruler of a kingdom is chosen the same way. The screen shows a golden flash where a new ruler stands.
// A ruler has a trait. With the rulers law on (see court.ts) the trait shapes the economy of all the villages of the kingdom: a wise ruler makes more food,
// an industrious one more wood and stone, a greedy one taxes the people heavily and a kind one lightly. Rulers and mayors are saved with the world (see extras.ts).
// A ruler who is crowned may become charismatic (see gainTrait in culture.ts).
export type Trait = 'wise' | 'industrious' | 'greedy' | 'kind';
export const TRAITS: Trait[] = ['wise', 'industrious', 'greedy', 'kind'];

export interface Ruler {
  unit: number;
  name: string;
  trait: Trait;
  crowned: number;
}

const rulerMaps = new WeakMap<World, Map<number, Ruler>>();
const mayorMaps = new WeakMap<World, Map<number, Ruler>>();

// the rulers by kingdom number
function rulersOf(w: World): Map<number, Ruler> {
  let m = rulerMaps.get(w);
  if (!m) {
    m = new Map<number, Ruler>();
    rulerMaps.set(w, m);
  }
  return m;
}

// the mayors by village number
function mayorsOf(w: World): Map<number, Ruler> {
  let m = mayorMaps.get(w);
  if (!m) {
    m = new Map<number, Ruler>();
    mayorMaps.set(w, m);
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

// The ruler of the kingdom that a village belongs to, or undefined when it has none (no grown-up lives in the capital, or the ruler died and nobody has taken over yet).
// A ruler rules from the capital: when the capital changes, the ruler who does not live there any more is no longer the ruler.
export function rulerOf(w: World, village: number): Ruler | undefined {
  const kid = kingdomOf(w, village);
  const r = rulersOf(w).get(kid);
  if (!r) return undefined;
  const u = w.units;
  return u.alive[r.unit] === 1 && u.kingdom[r.unit] === capitalOf(w, kid) ? r : undefined;
}

// the kingdom a person rules, or -1
export function rulesKingdom(w: World, unit: number): number {
  let found = -1;
  rulersOf(w).forEach((r, kid) => {
    if (r.unit === unit && w.units.alive[unit] === 1 && w.units.kingdom[unit] === capitalOf(w, kid)) found = kid;
  });
  return found;
}

export function rulerLine(w: World, village: number): string {
  const r = rulerOf(w, village);
  if (!r) return '';
  const kid = kingdomOf(w, village);
  const kd = w.kingdoms[kid];
  return 'Ruler: ' + rulerTitle(kd.race, w.units.sex[r.unit] === 1) + ' ' + r.name + ', age ' + Math.floor(w.units.age[r.unit]) + ', ' + r.trait;
}

// the mayor of a village, or undefined when it has none
export function mayorOf(w: World, village: number): Ruler | undefined {
  const m = mayorsOf(w).get(village);
  if (!m) return undefined;
  return w.units.alive[m.unit] === 1 && w.units.kingdom[m.unit] === village ? m : undefined;
}

export function mayorLine(w: World, village: number): string {
  const m = mayorOf(w, village);
  if (!m) return '';
  return 'Mayor: ' + m.name + ', age ' + Math.floor(w.units.age[m.unit]);
}

// Called every second of game time. It never touches the random numbers.
export function updateRulers(w: World): void {
  if (w.kingdoms.length === 0) return;
  const rulers = rulersOf(w);
  const mayors = mayorsOf(w);
  const u = w.units;
  // the oldest and the second oldest grown-up of every village, and the oldest ambitious one
  const oldest = new Map<number, number>();
  const second = new Map<number, number>();
  const bold = new Map<number, number>();
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0 || u.kind[i] >= 4 || u.kingdom[i] < 0 || u.age[i] < ADULT_AGE) continue;
    const k = u.kingdom[i];
    const cur = oldest.get(k);
    if (cur === undefined) {
      oldest.set(k, i);
    } else if (u.age[i] > u.age[cur]) {
      second.set(k, cur);
      oldest.set(k, i);
    } else {
      const s = second.get(k);
      if (s === undefined || u.age[i] > u.age[s]) second.set(k, i);
    }
    if (hasTrait(w, i, TRAIT.AMBITIOUS)) {
      const b = bold.get(k);
      if (b === undefined || u.age[i] > u.age[b]) bold.set(k, i);
    }
  }
  // the rulers, one for every kingdom
  const seen = new Set<number>();
  for (const v of w.kingdoms) {
    if (!v.alive) continue;
    const kid = kingdomOf(w, v.id);
    if (seen.has(kid)) continue;
    seen.add(kid);
    const cap = capitalOf(w, kid);
    if (cap < 0) continue;
    const capital = w.kingdoms[cap];
    const old = rulers.get(kid);
    if (old && u.alive[old.unit] === 1 && u.kingdom[old.unit] === cap) {
      // the ruler lives: the line of succession is worked out again
      noteLine(w, kid, old.unit);
      continue;
    }
    if (old) {
      pushEvent(w, 'ruler', rulerTitle(capital.race, u.sex[old.unit] === 1) + ' ' + old.name + ' of ' + capital.name + (u.alive[old.unit] === 1 ? ' no longer rules from the capital' : ' has died'), capital.cx, capital.cy, cap);
      rulers.delete(kid);
    }
    // the first of the line who is alive and grown up inherits the crown (and moves to the capital if need be); without one an ambitious grown-up of the capital, or else the oldest, is crowned
    let heir = takeHeir(w, kid, old ? old.unit : -1);
    const inherited = heir >= 0;
    if (!inherited) {
      const seeker = bold.get(cap);
      const next = seeker !== undefined ? seeker : oldest.get(cap);
      if (next === undefined) continue;
      heir = next;
    }
    bringToCapital(w, heir, capital);
    const r: Ruler = { unit: heir, name: rulerName(w, heir), trait: traitFor(w, heir), crowned: w.tick };
    rulers.set(kid, r);
    // the line of the new ruler is worked out at once, so that it is ready if they die before the next second
    noteLine(w, kid, heir);
    pushEvent(w, 'ruler', rulerTitle(capital.race, u.sex[heir] === 1) + (inherited ? ' ' + r.name + ' inherits the crown of ' : ' ' + r.name + ' now rules ') + capital.name, capital.cx, capital.cy, cap);
    // the crowning is shown on the map as a golden flash where the new ruler stands
    pushFx(w, FX.CROWN, u.x[heir], u.y[heir], capital.color, 0);
    // being crowned can make a person charismatic
    if (chanceOf(w, heir, 11, 0.3)) gainTrait(w, heir, TRAIT.CHARISMATIC, 'after being crowned');
  }
  // the mayors, one for every village: the oldest grown-up who is not the ruler
  for (const v of w.kingdoms) {
    if (!v.alive) continue;
    const ruler = rulerOf(w, v.id);
    const rulerUnit = ruler ? ruler.unit : -1;
    const old = mayors.get(v.id);
    if (old && u.alive[old.unit] === 1 && u.kingdom[old.unit] === v.id && old.unit !== rulerUnit) continue;
    mayors.delete(v.id);
    let pick = oldest.get(v.id);
    if (pick === rulerUnit) pick = second.get(v.id);
    if (pick === undefined) continue;
    const m: Ruler = { unit: pick, name: rulerName(w, pick), trait: traitFor(w, pick), crowned: w.tick };
    mayors.set(v.id, m);
    pushEvent(w, 'ruler', 'Mayor ' + m.name + ' now leads ' + v.name, v.cx, v.cy, v.id);
  }
}

// the rulers as a list, one for each kingdom that has one; the mayors have the same record, with the number of the village in kingdom
export interface RulerRecord {
  kingdom: number;
  unit: number;
  name: string;
  trait: Trait;
  crowned: number;
}

function recordsOf(m: Map<number, Ruler>): RulerRecord[] {
  const out: RulerRecord[] = [];
  m.forEach((r, k) => out.push({ kingdom: k, unit: r.unit, name: r.name, trait: r.trait, crowned: r.crowned }));
  return out;
}

export function exportRulers(w: World): RulerRecord[] {
  return recordsOf(rulersOf(w));
}

export function importRulers(w: World, list: RulerRecord[]): void {
  const m = rulersOf(w);
  m.clear();
  for (const r of list) m.set(r.kingdom, { unit: r.unit, name: r.name, trait: r.trait, crowned: r.crowned });
}

export function exportMayors(w: World): RulerRecord[] {
  return recordsOf(mayorsOf(w));
}

export function importMayors(w: World, list: RulerRecord[]): void {
  const m = mayorsOf(w);
  m.clear();
  for (const r of list) m.set(r.kingdom, { unit: r.unit, name: r.name, trait: r.trait, crowned: r.crowned });
}
