import { ADULT_AGE, KIND, ST } from '../shared/constants';
import { FX } from '../shared/fx';
import { pushEvent } from './world';
import type { World } from './world';
import { pushFx } from './fx';
import { personName, parentsOf } from './culture';
import { releaseJob } from './units';
import { kingdomOf, capitalOf } from './kingdoms';

// Every kingdom has one ruler, who lives in its capital. Every village has a mayor, the oldest grown-up of the village after the ruler.
// The crown is hereditary (see lineOf): when the ruler dies, it passes to the ruler's own eldest grown child (absolute primogeniture: the eldest child, a son or a daughter, as in most monarchies today),
// then to the other children and grandchildren; with no child grown up, to the nearest kin of the ruler: brothers and sisters, then their children, then cousins, and last the parents.
// The heir may live in any village of the kingdom: he or she moves to the capital to be crowned. Only when the ruler has no kin at all does the crown go to the oldest grown-up of the capital (see successor).
// The history says which it was. The first ruler of a kingdom is the oldest grown-up of its capital. The screen shows a golden flash where a new ruler stands.
// A ruler has a trait. With the rulers law on (see court.ts) the trait shapes the economy of all the villages of the kingdom: a wise ruler makes more food,
// an industrious one more wood and stone, a greedy one taxes the people heavily and a kind one lightly. Rulers and mayors are saved with the world (see extras.ts).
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
// the line of succession of every kingdom, worked out every second while its ruler lives; it is not saved, a loaded world works it out again in the first second
const lineMaps = new WeakMap<World, Map<number, number[]>>();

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

function linesOf(w: World): Map<number, number[]> {
  let m = lineMaps.get(w);
  if (!m) {
    m = new Map<number, number[]>();
    lineMaps.set(w, m);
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

// Who takes over when a kingdom has no ruler and the ruler has no kin to inherit: the oldest grown-up of its capital (oldest maps a village to its oldest grown-up).
function successor(capital: number, oldest: Map<number, number>): number | undefined {
  return oldest.get(capital);
}

// a person and the people they come from: each one with the number of generations up (the person is 0, the parents 1, the grandparents 2), as far as four generations
function ancestors(w: World, i: number, depth: number): Map<number, number> {
  const m = new Map<number, number>();
  m.set(i, 0);
  let frontier = [i];
  for (let g = 1; g <= depth; g++) {
    const next: number[] = [];
    for (const p of frontier) {
      for (const q of parentsOf(w, p)) {
        if (!m.has(q)) {
          m.set(q, g);
          next.push(q);
        }
      }
    }
    frontier = next;
  }
  return m;
}

// The line of succession of a ruler, worked out while they live, from the families of the people (see culture.ts). Everyone grown up in the kingdom who is kin to the ruler is in it, in this order:
// first the descendants (children, then grandchildren, and so on), then the nearest of the other kin (brothers and sisters, then their children and the ruler's cousins, by how many steps up
// to a common ancestor and down again), and last the ancestors (the parents). Of equal standing the eldest comes first. Kin is followed through people who have died.
function lineOf(w: World, ruler: number, kid: number): number[] {
  const u = w.units;
  const mine = ancestors(w, ruler, 4);
  const rows: number[][] = [];
  for (let j = 0; j < u.count; j++) {
    if (j === ruler || u.alive[j] !== 1 || u.kind[j] >= 4 || u.kingdom[j] < 0 || u.age[j] < ADULT_AGE || kingdomOf(w, u.kingdom[j]) !== kid) continue;
    const theirs = ancestors(w, j, 4);
    let degree = 99;
    theirs.forEach((gj, x) => {
      const gr = mine.get(x);
      if (gr !== undefined && gr + gj < degree) degree = gr + gj;
    });
    if (degree === 99) continue;
    const cls = theirs.has(ruler) ? 0 : mine.has(j) ? 2 : 1;
    rows.push([cls, degree, -u.age[j], j]);
  }
  rows.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return rows.map((r) => r[3]);
}

// Called every second of game time. It never touches the random numbers.
export function updateRulers(w: World): void {
  if (w.kingdoms.length === 0) return;
  const rulers = rulersOf(w);
  const mayors = mayorsOf(w);
  const lines = linesOf(w);
  const u = w.units;
  // the oldest and the second oldest grown-up of every village
  const oldest = new Map<number, number>();
  const second = new Map<number, number>();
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
      lines.set(kid, lineOf(w, old.unit, kid));
      continue;
    }
    if (old) {
      pushEvent(w, 'ruler', rulerTitle(capital.race, u.sex[old.unit] === 1) + ' ' + old.name + ' of ' + capital.name + (u.alive[old.unit] === 1 ? ' no longer rules from the capital' : ' has died'), capital.cx, capital.cy, cap);
      rulers.delete(kid);
    }
    // the first of the line who is alive and grown up inherits the crown (and moves to the capital if need be); without one the oldest grown-up of the capital is crowned
    let heir = -1;
    if (old) {
      for (const c of lines.get(kid) || []) {
        if (c !== old.unit && u.alive[c] === 1 && u.kind[c] < 4 && u.kingdom[c] >= 0 && u.age[c] >= ADULT_AGE && kingdomOf(w, u.kingdom[c]) === kid) {
          heir = c;
          break;
        }
      }
    }
    lines.delete(kid);
    const inherited = heir >= 0;
    if (!inherited) {
      const next = successor(cap, oldest);
      if (next === undefined) continue;
      heir = next;
    }
    if (u.kingdom[heir] !== cap) {
      // an heir who lived in another village of the kingdom comes to the capital to be crowned
      releaseJob(w, heir);
      u.kingdom[heir] = cap;
      u.x[heir] = capital.cx + 0.5;
      u.y[heir] = capital.cy + 1.5;
      u.path[heir] = null;
      u.state[heir] = ST.IDLE;
      u.timer[heir] = 0;
    }
    const r: Ruler = { unit: heir, name: rulerName(w, heir), trait: traitFor(w, heir), crowned: w.tick };
    rulers.set(kid, r);
    // the line of the new ruler is worked out at once, so that it is ready if they die before the next second
    lines.set(kid, lineOf(w, heir, kid));
    pushEvent(w, 'ruler', rulerTitle(capital.race, u.sex[heir] === 1) + ' ' + r.name + (inherited ? ' inherits the crown of ' : ' now rules ') + capital.name, capital.cx, capital.cy, cap);
    // the crowning is shown on the map as a golden flash where the new ruler stands
    pushFx(w, FX.CROWN, u.x[heir], u.y[heir], capital.color, 0);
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
