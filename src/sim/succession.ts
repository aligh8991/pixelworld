import { ADULT_AGE, ST } from '../shared/constants';
import { TRAIT } from '../shared/traits';
import { parentsOf } from './culture';
import { releaseJob } from './units';
import { kingdomOf } from './kingdoms';
import { hasTrait } from './traits';
import type { World, Kingdom } from './world';

// Who inherits the crown. The crown is hereditary: when the ruler dies, it passes to the ruler's own eldest grown child (absolute primogeniture: the eldest child, a son or a daughter, as in most monarchies today),
// then to the other children and grandchildren; with no child grown up, to the nearest kin of the ruler: brothers and sisters, then their children, then cousins, and last the parents.
// Of equal standing an ambitious person goes first, then the eldest.
// The heir may live in any village of the kingdom: he or she moves to the capital to be crowned (see bringToCapital).
// The line is worked out every second while the ruler lives (see noteLine), so it is ready when the ruler dies; it is not saved, a loaded world works it out again in the first second.
// Only when the ruler has no kin at all does the crown go to a grown-up of the capital (see updateRulers in ruler.ts).
// Kin is followed by person number (see Units.pid in world.ts), so it is never mixed up when the place of someone who died in the list of units is used again.
const lineMaps = new WeakMap<World, Map<number, number[]>>();

// the line of succession of every kingdom, by kingdom number
function linesOf(w: World): Map<number, number[]> {
  let m = lineMaps.get(w);
  if (!m) {
    m = new Map<number, number[]>();
    lineMaps.set(w, m);
  }
  return m;
}

// a person and the people they come from, all by person number: each one with the number of generations up (the person is 0, the parents 1, the grandparents 2), as far as four generations
function ancestors(w: World, pid: number, depth: number): Map<number, number> {
  const m = new Map<number, number>();
  m.set(pid, 0);
  let frontier = [pid];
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

// The line of succession of a ruler, from the families of the people (see culture.ts). Everyone grown up in the kingdom who is kin to the ruler is in it, in this order:
// first the descendants (children, then grandchildren, and so on), then the nearest of the other kin (brothers and sisters, then their children and the ruler's cousins, by how many steps up
// to a common ancestor and down again), and last the ancestors (the parents). Of equal standing the ambitious come first, then the eldest. Kin is followed through people who have died.
function lineOf(w: World, ruler: number, kid: number): number[] {
  const u = w.units;
  const rulerPid = u.pid[ruler];
  const mine = ancestors(w, rulerPid, 4);
  const rows: number[][] = [];
  for (let j = 0; j < u.count; j++) {
    if (j === ruler || u.alive[j] !== 1 || u.kind[j] >= 4 || u.kingdom[j] < 0 || u.age[j] < ADULT_AGE || kingdomOf(w, u.kingdom[j]) !== kid) continue;
    const theirs = ancestors(w, u.pid[j], 4);
    let degree = 99;
    theirs.forEach((gj, x) => {
      const gr = mine.get(x);
      if (gr !== undefined && gr + gj < degree) degree = gr + gj;
    });
    if (degree === 99) continue;
    const cls = theirs.has(rulerPid) ? 0 : mine.has(u.pid[j]) ? 2 : 1;
    rows.push([cls, degree, hasTrait(w, j, TRAIT.AMBITIOUS) ? 0 : 1, -u.age[j], j]);
  }
  rows.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
  return rows.map((r) => r[4]);
}

// works out the line of succession of the ruler of a kingdom again (while the ruler lives, and when a new ruler has been crowned)
export function noteLine(w: World, kid: number, ruler: number): void {
  linesOf(w).set(kid, lineOf(w, ruler, kid));
}

// The heir of a ruler who is gone: the first of the line who is alive, grown up and in the kingdom, or -1 if there is none (or no ruler went before, dead is -1).
// The line is used up either way, so the new ruler gets a line of their own (see noteLine).
export function takeHeir(w: World, kid: number, dead: number): number {
  const u = w.units;
  const line = linesOf(w).get(kid) || [];
  linesOf(w).delete(kid);
  if (dead < 0) return -1;
  for (const c of line) {
    if (c !== dead && u.alive[c] === 1 && u.kind[c] < 4 && u.kingdom[c] >= 0 && u.age[c] >= ADULT_AGE && kingdomOf(w, u.kingdom[c]) === kid) return c;
  }
  return -1;
}

// an heir who lived in another village of the kingdom comes to the capital to be crowned
export function bringToCapital(w: World, heir: number, capital: Kingdom): void {
  const u = w.units;
  if (u.kingdom[heir] === capital.id) return;
  releaseJob(w, heir);
  u.kingdom[heir] = capital.id;
  u.x[heir] = capital.cx + 0.5;
  u.y[heir] = capital.cy + 1.5;
  u.path[heir] = null;
  u.state[heir] = ST.IDLE;
  u.timer[heir] = 0;
}
