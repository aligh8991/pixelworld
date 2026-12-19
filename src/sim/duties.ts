import { ST, JOB, B } from '../shared/constants';
import { BX } from '../shared/buildings';
import { rulerOf, mayorOf } from './ruler';
import { soldier } from './war';
import { releaseJob } from './units';
import { findPath, isWalkable } from './pathfind';
import { gatesOf, UPGRADE } from './castle';
import type { World, Kingdom, PlanItem } from './world';

// The duties of a ruler and of a mayor. They do not cut wood, dig stone, work in the fields or build, and they do not serve in the army or leave as settlers:
// they walk their land. A ruler holds court at the keep (and in the middle of the village when there is no keep), visits the houses, the shops and the gates of the capital;
// a mayor goes round the middle of the village, its houses, shops and fields, and its gates. Now and then they stop for a while to talk with the people.
// This is checked every tick, before the people decide what to do, so a ruler or a mayor never gets as far as picking a job.
const COURT_CHANCE_KING = 0.4;
const COURT_CHANCE_MAYOR = 0.25;

// whether the person is the ruler of a kingdom or the mayor of a village
export function isRanked(w: World, i: number): boolean {
  const k = w.units.kingdom[i];
  if (k < 0 || w.units.kind[i] >= 4) return false;
  const m = mayorOf(w, k);
  if (m && m.unit === i) return true;
  const r = rulerOf(w, k);
  return !!r && r.unit === i;
}

// the tile at or near (x, y) that people can stand on, or -1
function standable(w: World, x: number, y: number): number {
  const n = w.size;
  for (let r = 0; r <= 3; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < n && yy < n && isWalkable(w, yy * n + xx, false)) return yy * n + xx;
      }
    }
  }
  return -1;
}

// where a ruler or a mayor goes next
function dutyTile(w: World, kd: Kingdom, king: boolean): number {
  const n = w.size;
  const items = kd.plan.filter((p) => p.st === 2);
  const pick = (test: (p: PlanItem) => boolean): PlanItem | null => {
    const list = items.filter(test);
    return list.length > 0 ? list[w.rng.int(list.length)] : null;
  };
  const house = (p: PlanItem): boolean => p.t === B.HOUSE && p.v !== UPGRADE && (p.v & 3) === 0 && w.bld[p.y * n + p.x] === B.HOUSE;
  const shop = (p: PlanItem): boolean => p.t >= BX.WINDMILL && p.t <= BX.TAVERN && (p.v & 3) === 0 && w.bld[p.y * n + p.x] === p.t;
  const keep = (p: PlanItem): boolean => p.t === B.KEEP && p.v === 0;
  const field = (p: PlanItem): boolean => p.t === B.FARM && w.bld[p.y * n + p.x] === B.FARM;
  const r = w.rng.next();
  let spot: PlanItem | null = null;
  if (king) spot = r < 0.35 ? pick(keep) : r < 0.6 ? pick(house) : r < 0.8 ? null : pick(shop);
  else spot = r < 0.3 ? null : r < 0.6 ? pick(house) : r < 0.85 ? pick(shop) || pick(field) : null;
  if (spot) return standable(w, spot.x + w.rng.int(2), spot.y + 2);
  const gates = gatesOf(kd);
  // a ruler goes to a gate in one visit in five, a mayor in one in seven; the rest of the time they go to the middle of the village
  if (gates.length > 0 && w.rng.next() < (king ? 0.5 : 0.3)) {
    const g = gates[w.rng.int(gates.length)];
    return standable(w, g % n, Math.floor(g / n));
  }
  return standable(w, kd.cx + w.rng.int(7) - 3, kd.cy + w.rng.int(7) - 3);
}

function tend(w: World, i: number, kd: Kingdom, king: boolean): void {
  const u = w.units;
  if (u.alive[i] !== 1 || u.state[i] === ST.FIGHT) return;
  // a ruler or a mayor does not serve in the army
  soldier[i] = 0;
  const job = u.job[i];
  const working = (job >= JOB.WOOD && job <= JOB.BUILD) || (job === JOB.WANDER && u.target[i] <= -2);
  if (working) {
    releaseJob(w, i);
    u.state[i] = ST.IDLE;
    u.path[i] = null;
    u.moving[i] = 0;
    u.timer[i] = 0;
  }
  if (u.state[i] !== ST.IDLE || u.timer[i] > 0) return;
  // no way to look for a path this tick: wait a little, so that the person does not pick a job in the meantime
  if (w.pathBudget <= 0) {
    u.timer[i] = 0.3;
    return;
  }
  if (w.rng.chance(king ? COURT_CHANCE_KING : COURT_CHANCE_MAYOR)) {
    u.timer[i] = w.rng.range(5, 10);
    return;
  }
  const goal = dutyTile(w, kd, king);
  if (goal < 0) {
    u.timer[i] = 1.5;
    return;
  }
  const n = w.size;
  w.pathBudget--;
  const path = findPath(w, Math.floor(u.x[i]), Math.floor(u.y[i]), goal % n, Math.floor(goal / n), false, 800);
  if (path && path.length > 0) {
    u.job[i] = JOB.WANDER;
    u.target[i] = -1;
    u.path[i] = path;
    u.pathI[i] = 0;
    u.state[i] = ST.WALK;
  } else {
    u.timer[i] = 1.5;
  }
}

// every tick, before the people decide: the ruler of every kingdom (in its capital) and the mayor of every village
export function updateDuties(w: World): void {
  const u = w.units;
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    const r = rulerOf(w, kd.id);
    if (r && u.kingdom[r.unit] === kd.id) tend(w, r.unit, kd, true);
    const m = mayorOf(w, kd.id);
    if (m) tend(w, m.unit, kd, false);
  }
}
