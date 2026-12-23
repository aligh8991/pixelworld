import { ST, JOB, KIND, B, ADULT_AGE, KIND_HP, MAX_UNITS } from '../shared/constants';
import { BX } from '../shared/buildings';
import { findPath, isWalkable } from './pathfind';
import { UPGRADE } from './castle';
import { isSoldier } from './war';
import { isRanked } from './duties';
import { lawsOf } from './laws';
import { addKnowledge } from './knowledge';
import type { World, Kingdom } from './world';

// The daily routines of the villagers, with the routines law on (it is off in a bare world and on in the game): a villager who sets out on an ordinary stroll (see wanderPerson in units.ts)
// may instead go to one of three places and stay there a while. Only the strolls are used, so the work of the village (wood, stone, fields, building) is never held up.
// - rest: home. The villager walks to the side of a house, stands there for eight to fourteen seconds and heals a little (half a point of health a second);
// - socialize: the tavern, if the village has one. Ten to eighteen seconds on the street side of it; with the culture law on the talk adds a little knowledge to the kingdom;
// - pray: the temple, if the village has one. Eight to twelve seconds, and the same little knowledge.
// A village without a tavern or a temple just rests. Soldiers, rulers and mayors keep to their own duties and have no routines, and neither have children.
// It is all kept on the side, by person (see pid in world.ts), in no file but this one: units.ts does not know about it, and step.ts calls routineAfter right after the work of every person.
// While the villager is at the place he is in the state of work with no job, so the walking and working code leaves him be and ends the stay by itself when the time is up.
export const ACT = { NONE: 0, REST: 1, SOCIAL: 2, PRAY: 3 };
const WALKING = 1;
const DOING = 2;
// the chance that a stroll becomes a routine, and the shares of the three routines (rest first, then the tavern, then the temple)
export const ROUTINE_CHANCE = 0.3;
const SHARE_REST = 0.45;
const SHARE_SOCIAL = 0.75;
// how long a stay lasts, in seconds, by routine
const STAY: number[][] = [[0, 0], [8, 14], [10, 18], [8, 12]];
// health that a rest gives each tick, and knowledge that talk and prayer give each tick
export const REST_HEAL = 0.05;
export const TALK_KNOWLEDGE = 0.002;
// a villager this near his spot (in tiles) has arrived
const ARRIVED = 2.2;

interface Routines {
  // the person whose routine this place in the list holds; a place that someone else has now is not theirs
  pid: Int32Array;
  phase: Uint8Array;
  act: Uint8Array;
  gx: Float32Array;
  gy: Float32Array;
}

const byWorld = new WeakMap<World, Routines>();

function routinesOf(w: World): Routines {
  let r = byWorld.get(w);
  if (!r) {
    r = { pid: new Int32Array(MAX_UNITS), phase: new Uint8Array(MAX_UNITS), act: new Uint8Array(MAX_UNITS), gx: new Float32Array(MAX_UNITS), gy: new Float32Array(MAX_UNITS) };
    byWorld.set(w, r);
  }
  return r;
}

// a spot beside a finished house of the village (the top-left piece of it), a side chosen at random, or on the street side of a finished tavern or temple
function spotFor(w: World, kd: Kingdom, act: number): number[] | null {
  const n = w.size;
  for (let tries = 0; tries < 8 && kd.plan.length > 0; tries++) {
    const p = kd.plan[w.rng.int(kd.plan.length)];
    if (p.st !== 2 || (p.v & 3) !== 0) continue;
    if (act === ACT.REST) {
      if (p.t !== B.HOUSE || p.v === UPGRADE) continue;
      const side = w.rng.int(4);
      return [p.x + (side === 0 ? -1 : side === 1 ? 2 : w.rng.int(2)), p.y + (side === 2 ? -1 : side === 3 ? 2 : w.rng.int(2))];
    }
    const want = act === ACT.SOCIAL ? BX.TAVERN : BX.TEMPLE;
    if (p.t !== want || w.bld[p.y * n + p.x] !== p.t) continue;
    return [p.x + w.rng.int(2), p.y + 2];
  }
  return null;
}

// Sends this person to a routine: walks him to a spot for it. False if the village has no place for it, or there is no way there (or no path budget left this tick). Used by routineAfter, and by tests.
export function startRoutine(w: World, i: number, act: number): boolean {
  const u = w.units;
  const k = u.kingdom[i];
  if (act === ACT.NONE || u.kind[i] >= 4 || k < 0 || !w.kingdoms[k] || !w.kingdoms[k].alive || w.pathBudget <= 0) return false;
  const spot = spotFor(w, w.kingdoms[k], act);
  if (!spot) return false;
  const n = w.size;
  const mount = u.kind[i] === KIND.DWARF;
  if (spot[0] < 0 || spot[1] < 0 || spot[0] >= n || spot[1] >= n || !isWalkable(w, spot[1] * n + spot[0], mount)) return false;
  w.pathBudget--;
  const path = findPath(w, Math.floor(u.x[i]), Math.floor(u.y[i]), spot[0], spot[1], mount, 500);
  if (!path || path.length === 0) return false;
  const r = routinesOf(w);
  u.job[i] = JOB.WANDER;
  u.target[i] = -1;
  u.path[i] = path;
  u.pathI[i] = 0;
  u.state[i] = ST.WALK;
  r.pid[i] = u.pid[i];
  r.phase[i] = WALKING;
  r.act[i] = act;
  r.gx[i] = spot[0] + 0.5;
  r.gy[i] = spot[1] + 0.5;
  return true;
}

function clear(r: Routines, i: number): void {
  r.phase[i] = 0;
  r.act[i] = 0;
}

// follows a person who is on a routine: arrives, stays, and goes
function follow(w: World, r: Routines, i: number): void {
  const u = w.units;
  if (r.phase[i] === WALKING) {
    // still on the way
    if (u.state[i] === ST.WALK && u.job[i] === JOB.WANDER) return;
    // the walk is over: arrived, or something got in the way (a fight, a closed path)
    if (u.state[i] === ST.IDLE && Math.hypot(u.x[i] - r.gx[i], u.y[i] - r.gy[i]) <= ARRIVED) {
      const stay = STAY[r.act[i]];
      u.state[i] = ST.WORK;
      u.job[i] = JOB.NONE;
      u.path[i] = null;
      u.moving[i] = 0;
      u.timer[i] = w.rng.range(stay[0], stay[1]);
      r.phase[i] = DOING;
    } else {
      clear(r, i);
    }
    return;
  }
  // at the place: the stay ends when the work code has run the timer out and made him idle, or when something else took him away
  if (u.state[i] !== ST.WORK) {
    clear(r, i);
    return;
  }
  // no tool in his hands and no work bubble over his head, unless he is hungry
  if (u.hunger[i] <= 75) u.bubble[i] = 0;
  if (r.act[i] === ACT.REST) {
    const most = KIND_HP[u.kind[i]];
    if (u.hp[i] < most) u.hp[i] = Math.min(most, u.hp[i] + REST_HEAL);
  } else if (lawsOf(w).culture && u.kingdom[i] >= 0) {
    addKnowledge(w, u.kingdom[i], TALK_KNOWLEDGE);
  }
}

// Called by step.ts right after the work of one person (updateUnit), with whether he was idle before it. A person who is on a routine is followed; a person who has just set out on an ordinary stroll
// (idle before, walking now with no job but wandering and no shop shift) may be turned to a routine.
export function routineAfter(w: World, i: number, wasIdle: boolean): void {
  const u = w.units;
  if (u.kind[i] >= 4) return;
  const r = routinesOf(w);
  if (r.phase[i] !== 0) {
    if (r.pid[i] === u.pid[i]) follow(w, r, i);
    else clear(r, i);
    return;
  }
  if (!wasIdle || u.state[i] !== ST.WALK || u.job[i] !== JOB.WANDER || u.target[i] !== -1) return;
  if (u.kingdom[i] < 0 || u.age[i] < ADULT_AGE || isSoldier(i) || isRanked(w, i)) return;
  if (!w.rng.chance(ROUTINE_CHANCE)) return;
  const roll = w.rng.next();
  const act = roll < SHARE_REST ? ACT.REST : roll < SHARE_SOCIAL ? ACT.SOCIAL : ACT.PRAY;
  if (!startRoutine(w, i, act) && act !== ACT.REST) startRoutine(w, i, ACT.REST);
}

const WALKING_TEXT = ['', 'Heading home to rest', 'Heading to the tavern', 'Heading to the temple'];
const DOING_TEXT = ['', 'Resting at home', 'Socializing at the tavern', 'Praying at the temple'];

// what a person on a routine is doing, in a few words, or '' when he is on none
export function activityName(w: World, i: number): string {
  const r = byWorld.get(w);
  if (!r || i < 0 || i >= w.units.count || r.phase[i] === 0 || r.pid[i] !== w.units.pid[i]) return '';
  return (r.phase[i] === WALKING ? WALKING_TEXT : DOING_TEXT)[r.act[i]] || '';
}

// what a person on a shift at a shop is doing, by the shop (see the shifts in routineSpot in units.ts), or '' when he is on none
const SHIFT_TEXT: Record<number, string> = {
  [BX.WELL]: 'Drawing water',
  [BX.GRANARY]: 'Storing grain',
  [BX.SAWMILL]: 'Sawing at the sawmill',
  [BX.WINDMILL]: 'Milling grain',
  [BX.QUARRY]: 'Quarrying stone',
  [BX.MINE]: 'Mining ore',
  [BX.MARKET]: 'Trading at the market',
  [BX.SMITHY]: 'Smithing',
  [BX.BREWERY]: 'Brewing',
  [BX.TEMPLE]: 'Tending the temple',
  [BX.TAVERN]: 'Serving at the tavern',
};

export function shiftName(w: World, i: number): string {
  const u = w.units;
  if (u.job[i] !== JOB.WANDER || u.state[i] !== ST.WORK || u.target[i] > -2 || u.kingdom[i] < 0 || !w.kingdoms[u.kingdom[i]]) return '';
  const p = w.kingdoms[u.kingdom[i]].plan[-2 - u.target[i]];
  return p ? SHIFT_TEXT[p.t] || '' : '';
}
