import { ST, JOB, KIND, B, T, ADULT_AGE, KIND_HP, MAX_UNITS } from '../shared/constants';
import { BX } from '../shared/buildings';
import { TIER } from '../shared/look';
import { findPath, isWalkable } from './pathfind';
import { UPGRADE } from './castle';
import { isSoldier } from './war';
import { isRanked } from './duties';
import { lawsOf, lawOn } from './laws';
import { addKnowledge, hasDiscovery } from './knowledge';
import { loadoutOf, giveMetal } from './loadout';
import { gradeOf } from './arms';
import { killUnit } from './units';
import { queryNear } from './world';
import type { World, Kingdom } from './world';

// The daily routines of the villagers, with the routines law on (it is off in a bare world and on in the game): a villager who sets out on an ordinary stroll (see wanderPerson in units.ts)
// may instead go to one of three places and stay there a while. Only the strolls are used, so the work of the village (wood, stone, fields, building) is never held up.
// - rest: home. The villager walks to the side of a house, stands there for eight to fourteen seconds and heals a little (half a point of health a second);
// - socialize: the tavern, if the village has one. Ten to eighteen seconds on the street side of it; with the culture law on the talk adds a little knowledge to the kingdom;
// - pray: the temple, if the village has one. Eight to twelve seconds, and the same little knowledge.
// A village without a tavern or a temple just rests. Soldiers, rulers and mayors keep to their own duties and have no routines, and neither have children.
// - hunt, with the hunting law on (also off in a bare world and on in the game): the villager sets off after a sheep of a herd that grazes near the village, chases it (he aims again every second as it moves),
//   and when he is close he stands over it for two or three seconds and makes the kill; the meat goes to the stores of the village (8 food) and takes the edge off his own hunger.
//   Only a herd of four or more is hunted, so a flock is never wiped out, and a village that is short of food hunts far more than one that is not. A woman who is with child does not go.
// - fish, with the fishing law on (also off in a bare world and on in the game): the villager walks to a shore near the village (dry ground with water beside it), casts for six to ten seconds, and three casts in four
//   bring a catch, 4 food for the stores and a little off his hunger. A village that is short of food fishes far more than one that is not. A village with no shore within reach has nobody fishing. (The fishing boats of the harbors are in ports.ts.)
// - craft, with the crafting law on (also off in a bare world and on in the game): when a village has a finished smithy, ore to spare and a soldier with no metal of his own, a villager on a stroll may go and work at the smithy
//   for eight to twelve seconds, and then he forges a kit for that soldier: iron if the village has three iron or more (one is used), else copper if it has three or more and may work it (see tiersOf in arms.ts: with the culture law on
//   a kingdom works copper once it has found masonry). The kit is given to the soldier as his own metal (see loadout.ts), so it stays with him, and is saved with him, even when the kingdom has no ore left. The three that are kept
//   back are for the barracks and the tools. A kingdom with a better grade than iron (steel and the others, see GRADES in arms.ts) forges nothing, because a metal of his own would take the grade away from the soldier.
// It is all kept on the side, by person (see pid in world.ts), in no file but this one: units.ts does not know about it, and step.ts calls routineAfter right after the work of every person.
// While the villager is at the place he is in the state of work with no job, so the walking and working code leaves him be and ends the stay by itself when the time is up.
export const ACT = { NONE: 0, REST: 1, SOCIAL: 2, PRAY: 3, HUNT: 4, CRAFT: 5, FISH: 6 };
const WALKING = 1;
const DOING = 2;
// the chance that a stroll becomes a routine, and the shares of the three routines (rest first, then the tavern, then the temple)
export const ROUTINE_CHANCE = 0.3;
const SHARE_REST = 0.45;
const SHARE_SOCIAL = 0.75;
// how long a stay lasts, in seconds, by routine
const STAY: number[][] = [[0, 0], [8, 14], [10, 18], [8, 12], [2, 3], [8, 12], [6, 10]];
// health that a rest gives each tick, and knowledge that talk and prayer give each tick
export const REST_HEAL = 0.05;
export const TALK_KNOWLEDGE = 0.002;
// a villager this near his spot (in tiles) has arrived
const ARRIVED = 2.2;
// hunting: the chance that a stroll becomes a hunt when the village has food enough (food at least this many for every person) and when it has not, how far from the village and from the hunter prey is looked for,
// how many sheep make a herd, how near the hunter must be to start the kill and to land it, and what a kill brings
export const HUNT_FED = 4;
export const HUNT_CHANCE_FED = 0.03;
export const HUNT_CHANCE_HUNGRY = 0.25;
const HUNT_FROM_VILLAGE = 26;
const HUNT_FROM_HUNTER = 22;
const HERD_MIN = 4;
const HERD_RADIUS = 8;
const HUNT_REACH = 1.6;
const HUNT_HIT = 3.5;
export const MEAT = 8;
const MEAL = 30;
// fishing: the chance that a stroll becomes a fishing trip when the village has food enough (see HUNT_FED) and when it has not, how far from the middle of the village a shore is looked for and how many tiles are tried,
// the chance that a cast brings a catch, and what a catch brings (food for the village and off the hunger of the fisher)
export const FISH_CHANCE_FED = 0.04;
export const FISH_CHANCE_HUNGRY = 0.2;
const SHORE_RANGE = 16;
const SHORE_TRIES = 150;
export const CATCH_CHANCE = 0.75;
export const CATCH = 4;
const CATCH_MEAL = 15;
// crafting: the chance that a stroll becomes a visit to the smithy when there is something to forge, and the ore that stays in the stores
export const CRAFT_CHANCE = 0.2;
export const FORGE_RESERVE = 3;

interface Routines {
  // the person whose routine this place in the list holds; a place that someone else has now is not theirs
  pid: Int32Array;
  phase: Uint8Array;
  act: Uint8Array;
  gx: Float32Array;
  gy: Float32Array;
  // the sheep a hunter is after, and its person number
  prey: Int32Array;
  preyPid: Int32Array;
  // how many kills the hunters of this world have made, how many kits the smiths have forged and how many catches the fishers have brought
  kills: number;
  forged: number;
  fished: number;
}

const byWorld = new WeakMap<World, Routines>();

function routinesOf(w: World): Routines {
  let r = byWorld.get(w);
  if (!r) {
    r = {
      pid: new Int32Array(MAX_UNITS),
      phase: new Uint8Array(MAX_UNITS),
      act: new Uint8Array(MAX_UNITS),
      gx: new Float32Array(MAX_UNITS),
      gy: new Float32Array(MAX_UNITS),
      prey: new Int32Array(MAX_UNITS).fill(-1),
      preyPid: new Int32Array(MAX_UNITS),
      kills: 0,
      forged: 0,
      fished: 0,
    };
    byWorld.set(w, r);
  }
  return r;
}

// how many animals the hunters of this world have killed
export function huntedCount(w: World): number {
  const r = byWorld.get(w);
  return r ? r.kills : 0;
}

// how many kits the smiths of this world have forged
export function forgedCount(w: World): number {
  const r = byWorld.get(w);
  return r ? r.forged : 0;
}

// how many catches the fishers of this world have brought
export function fishedCount(w: World): number {
  const r = byWorld.get(w);
  return r ? r.fished : 0;
}

// the metal a smith of this village could forge now (2 iron, 1 copper), or -1 for none: no better grade, ore beyond the reserve, and copper only where the kingdom may work it
function forgeMetal(w: World, kd: Kingdom): number {
  if (gradeOf(w, kd.id) >= 0) return -1;
  if (kd.iron >= FORGE_RESERVE) return TIER.IRON;
  if ((kd.copper || 0) >= FORGE_RESERVE && (!lawsOf(w).culture || hasDiscovery(w, kd.id, 'masonry'))) return TIER.COPPER;
  return -1;
}

// the soldiers of this village who have no metal of their own
function unforged(w: World, kd: Kingdom): number[] {
  const u = w.units;
  const out: number[] = [];
  for (let j = 0; j < u.count; j++) {
    if (u.alive[j] !== 1 || u.kind[j] >= 4 || u.kingdom[j] !== kd.id || !isSoldier(j)) continue;
    const given = loadoutOf(w, j);
    if (!given || given.metal < 0) out.push(j);
  }
  return out;
}

// Forges a kit for one of the soldiers of the village of this smith: gives him the metal as his own and uses one ore. Returns the number of the soldier, or -1 when there was nothing to forge.
export function forgeArmour(w: World, smith: number): number {
  const u = w.units;
  const k = u.kingdom[smith];
  if (k < 0 || !w.kingdoms[k] || !w.kingdoms[k].alive) return -1;
  const kd = w.kingdoms[k];
  const metal = forgeMetal(w, kd);
  if (metal < 0) return -1;
  const who = unforged(w, kd);
  if (who.length === 0) return -1;
  const j = who[w.rng.int(who.length)];
  giveMetal(w, j, metal);
  if (metal === TIER.IRON) kd.iron -= 1;
  else kd.copper = (kd.copper || 0) - 1;
  routinesOf(w).forged++;
  return j;
}

// a spot beside a finished house of the village (the top-left piece of it), a side chosen at random, or on the street side of a finished tavern, temple or smithy.
// A building is four pieces of the plan and only the top-left one counts, so the whole plan is looked through, from a random place in it, and the first fitting building is taken.
function spotFor(w: World, kd: Kingdom, act: number): number[] | null {
  const n = w.size;
  const len = kd.plan.length;
  const first = len > 0 ? w.rng.int(len) : 0;
  for (let k = 0; k < len; k++) {
    const p = kd.plan[(first + k) % len];
    if (p.st !== 2 || (p.v & 3) !== 0) continue;
    if (act === ACT.REST) {
      if (p.t !== B.HOUSE || p.v === UPGRADE) continue;
      const side = w.rng.int(4);
      return [p.x + (side === 0 ? -1 : side === 1 ? 2 : w.rng.int(2)), p.y + (side === 2 ? -1 : side === 3 ? 2 : w.rng.int(2))];
    }
    const want = act === ACT.SOCIAL ? BX.TAVERN : act === ACT.CRAFT ? BX.SMITHY : BX.TEMPLE;
    if (p.t !== want || w.bld[p.y * n + p.x] !== p.t) continue;
    return [p.x + w.rng.int(2), p.y + 2];
  }
  return null;
}

function isWater(t: number): boolean {
  return t === T.OCEAN || t === T.DEEP;
}

// a shore within SHORE_RANGE of the middle of the village: a tile a person can stand on with water on one of its four sides, or null when none of the tiles tried is one
function shoreSpot(w: World, kd: Kingdom, mount: boolean): number[] | null {
  const n = w.size;
  for (let tries = 0; tries < SHORE_TRIES; tries++) {
    const x = Math.floor(kd.cx + w.rng.range(-SHORE_RANGE, SHORE_RANGE));
    const y = Math.floor(kd.cy + w.rng.range(-SHORE_RANGE, SHORE_RANGE));
    if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1 || isWater(w.type[y * n + x]) || !isWalkable(w, y * n + x, mount)) continue;
    if (isWater(w.type[y * n + x - 1]) || isWater(w.type[y * n + x + 1]) || isWater(w.type[(y - 1) * n + x]) || isWater(w.type[(y + 1) * n + x])) return [x, y];
  }
  return null;
}

// Sends this person to a routine: walks him to a spot for it. False if the village has no place for it, or there is no way there (or no path budget left this tick). Used by routineAfter, and by tests.
export function startRoutine(w: World, i: number, act: number): boolean {
  if (act === ACT.HUNT) return startHunt(w, i);
  const u = w.units;
  const k = u.kingdom[i];
  if (act === ACT.NONE || u.kind[i] >= 4 || k < 0 || !w.kingdoms[k] || !w.kingdoms[k].alive || w.pathBudget <= 0) return false;
  // there must be something to forge for a visit to the smithy
  if (act === ACT.CRAFT && (forgeMetal(w, w.kingdoms[k]) < 0 || unforged(w, w.kingdoms[k]).length === 0)) return false;
  const n = w.size;
  const mount = u.kind[i] === KIND.DWARF;
  const spot = act === ACT.FISH ? shoreSpot(w, w.kingdoms[k], mount) : spotFor(w, w.kingdoms[k], act);
  if (!spot) return false;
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

// the sheep this village can hunt from where the hunter stands: the nearest one of a herd (HERD_MIN or more sheep within HERD_RADIUS of it) that is near the village and near the hunter, or -1
function findPrey(w: World, i: number, kd: Kingdom): number {
  const u = w.units;
  let best = -1;
  let bd = HUNT_FROM_HUNTER * HUNT_FROM_HUNTER;
  queryNear(w, u.x[i], u.y[i], HUNT_FROM_HUNTER, (j: number) => {
    if (u.alive[j] !== 1 || u.kind[j] !== KIND.SHEEP) return;
    if (Math.hypot(u.x[j] - kd.cx, u.y[j] - kd.cy) > HUNT_FROM_VILLAGE) return;
    const d = (u.x[j] - u.x[i]) * (u.x[j] - u.x[i]) + (u.y[j] - u.y[i]) * (u.y[j] - u.y[i]);
    if (d >= bd) return;
    let herd = 0;
    queryNear(w, u.x[j], u.y[j], HERD_RADIUS, (q: number) => {
      if (u.alive[q] === 1 && u.kind[q] === KIND.SHEEP) herd++;
    });
    if (herd >= HERD_MIN) {
      bd = d;
      best = j;
    }
  });
  return best;
}

// walks the hunter toward the prey (or toward where it is now); false if there is no way
function aim(w: World, r: Routines, i: number, prey: number): boolean {
  const u = w.units;
  const n = w.size;
  const mount = u.kind[i] === KIND.DWARF;
  const tx = Math.floor(u.x[prey]);
  const ty = Math.floor(u.y[prey]);
  if (tx < 0 || ty < 0 || tx >= n || ty >= n || !isWalkable(w, ty * n + tx, mount) || w.pathBudget <= 0) return false;
  w.pathBudget--;
  const path = findPath(w, Math.floor(u.x[i]), Math.floor(u.y[i]), tx, ty, mount, 500);
  if (!path || path.length === 0) return false;
  u.job[i] = JOB.WANDER;
  u.target[i] = -1;
  u.path[i] = path;
  u.pathI[i] = 0;
  u.state[i] = ST.WALK;
  r.gx[i] = u.x[prey];
  r.gy[i] = u.y[prey];
  return true;
}

// Sends this person hunting: false if he is not a grown villager of a living village, a woman with child, or there is no herd to hunt or no way to it.
export function startHunt(w: World, i: number): boolean {
  const u = w.units;
  const k = u.kingdom[i];
  if (u.kind[i] >= 4 || k < 0 || !w.kingdoms[k] || !w.kingdoms[k].alive || u.age[i] < ADULT_AGE || u.tx[i] > 0 || w.pathBudget <= 0) return false;
  const prey = findPrey(w, i, w.kingdoms[k]);
  if (prey < 0) return false;
  const r = routinesOf(w);
  if (!aim(w, r, i, prey)) return false;
  r.pid[i] = u.pid[i];
  r.phase[i] = WALKING;
  r.act[i] = ACT.HUNT;
  r.prey[i] = prey;
  r.preyPid[i] = u.pid[prey];
  return true;
}

function clear(r: Routines, i: number): void {
  r.phase[i] = 0;
  r.act[i] = 0;
  r.prey[i] = -1;
}

// follows a hunter: chases, stands over the prey, makes the kill
function followHunt(w: World, r: Routines, i: number): void {
  const u = w.units;
  const prey = r.prey[i];
  const live = prey >= 0 && prey < u.count && u.alive[prey] === 1 && u.pid[prey] === r.preyPid[i] && u.kind[prey] === KIND.SHEEP;
  const d = live ? Math.hypot(u.x[prey] - u.x[i], u.y[prey] - u.y[i]) : 1e9;
  if (r.phase[i] === WALKING) {
    if (!live) {
      clear(r, i);
      return;
    }
    if (d <= HUNT_REACH) {
      // close enough: he stands over it
      const stay = STAY[ACT.HUNT];
      u.state[i] = ST.WORK;
      u.job[i] = JOB.NONE;
      u.path[i] = null;
      u.moving[i] = 0;
      u.timer[i] = w.rng.range(stay[0], stay[1]);
      r.phase[i] = DOING;
      return;
    }
    if (u.state[i] === ST.WALK && u.job[i] === JOB.WANDER) {
      // on the chase: once a second he aims again if the prey has moved
      if (w.tick % 10 === i % 10 && Math.hypot(u.x[prey] - r.gx[i], u.y[prey] - r.gy[i]) > 2) aim(w, r, i, prey);
      return;
    }
    // the walk is over and the prey is still not within reach: aim again, or give up
    if (u.state[i] === ST.IDLE && aim(w, r, i, prey)) return;
    clear(r, i);
    return;
  }
  // standing over the prey: the work code ends it (and makes him idle) when the time is up
  if (u.state[i] === ST.WORK) {
    if (u.hunger[i] <= 75) u.bubble[i] = 0;
    return;
  }
  if (u.state[i] === ST.IDLE && live && d <= HUNT_HIT && u.kingdom[i] >= 0) {
    killUnit(w, prey, 'hunted');
    w.kingdoms[u.kingdom[i]].food += MEAT;
    u.hunger[i] = Math.max(0, u.hunger[i] - MEAL);
    r.kills++;
  }
  clear(r, i);
}

// a fisher whose time at the shore ran out: three casts in four bring a catch for the stores of the village
function cast(w: World, r: Routines, i: number): void {
  const u = w.units;
  const k = u.kingdom[i];
  if (k < 0 || !w.kingdoms[k] || !w.rng.chance(CATCH_CHANCE)) return;
  w.kingdoms[k].food += CATCH;
  u.hunger[i] = Math.max(0, u.hunger[i] - CATCH_MEAL);
  r.fished++;
}

// follows a person who is on a routine: arrives, stays, and goes
function follow(w: World, r: Routines, i: number): void {
  if (r.act[i] === ACT.HUNT) {
    followHunt(w, r, i);
    return;
  }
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
    // a smith whose time at the smithy ran out has finished the kit, a fisher has made his cast
    if (r.act[i] === ACT.CRAFT && u.state[i] === ST.IDLE) forgeArmour(w, i);
    else if (r.act[i] === ACT.FISH && u.state[i] === ST.IDLE) cast(w, r, i);
    clear(r, i);
    return;
  }
  // no tool in his hands and no work bubble over his head, unless he is hungry
  if (u.hunger[i] <= 75) u.bubble[i] = 0;
  if (r.act[i] === ACT.REST) {
    const most = KIND_HP[u.kind[i]];
    if (u.hp[i] < most) u.hp[i] = Math.min(most, u.hp[i] + REST_HEAL);
  } else if ((r.act[i] === ACT.SOCIAL || r.act[i] === ACT.PRAY) && lawsOf(w).culture && u.kingdom[i] >= 0) {
    addKnowledge(w, u.kingdom[i], TALK_KNOWLEDGE);
  }
}

// Called by step.ts right after the work of one person (updateUnit), with whether he was idle before it. A person who is on a routine is followed; a person who has just set out on an ordinary stroll
// (idle before, walking now with no job but wandering and no shop shift) may be sent hunting (hunting law), fishing (fishing law), to the smithy (crafting law) or turned to a routine (routines law).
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
  const kd = w.kingdoms[u.kingdom[i]];
  const hungry = kd.food < kd.pop * HUNT_FED;
  if (lawOn(w, 'hunting') && w.rng.chance(hungry ? HUNT_CHANCE_HUNGRY : HUNT_CHANCE_FED) && startHunt(w, i)) return;
  if (lawOn(w, 'fishing') && w.rng.chance(hungry ? FISH_CHANCE_HUNGRY : FISH_CHANCE_FED) && startRoutine(w, i, ACT.FISH)) return;
  if (lawOn(w, 'crafting') && w.rng.chance(CRAFT_CHANCE) && startRoutine(w, i, ACT.CRAFT)) return;
  if (!lawOn(w, 'routines') || !w.rng.chance(ROUTINE_CHANCE)) return;
  const roll = w.rng.next();
  const act = roll < SHARE_REST ? ACT.REST : roll < SHARE_SOCIAL ? ACT.SOCIAL : ACT.PRAY;
  if (!startRoutine(w, i, act) && act !== ACT.REST) startRoutine(w, i, ACT.REST);
}

const WALKING_TEXT = ['', 'Heading home to rest', 'Heading to the tavern', 'Heading to the temple', 'Tracking game', 'Heading to the smithy', 'Heading to the shore'];
const DOING_TEXT = ['', 'Resting at home', 'Socializing at the tavern', 'Praying at the temple', 'Hunting game', 'Forging armour', 'Fishing'];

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
