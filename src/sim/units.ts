import { DT, YEAR_SEC, ADULT_AGE, T, R, B, ST, JOB, BUB, KIND, KIND_SPEED, KIND_DMG, KIND_HUNGER, KIND_HP, WOOD_MUL, STONE_MUL, SOLID, MAX_UNITS, ORES } from '../shared/constants';
import { FX } from '../shared/fx';
import { BX } from '../shared/buildings';
import { TRAIT } from '../shared/traits';
import { rebuildReady, rebuildFirst } from './rebuild';
import { soldier, warStats, enemiesOf, generalOf, commandBonus, armyGathered, isRouting, noteDeath } from './war';
import { findPath, isWalkable } from './pathfind';
import { canBuildAt, UPGRADE } from './castle';
import { initUnit, touch, pushEvent, tileOf, queryNear } from './world';
import { pushFx } from './fx';
import { gainTrait, chanceOf } from './culture';
import { modsOf, hasTrait } from './traits';
import type { World, Kingdom } from './world';

// where each person was the last time we checked, to notice anyone who has stopped moving
const seenX = new Float32Array(MAX_UNITS);
const seenY = new Float32Array(MAX_UNITS);
const seenT = new Int32Array(MAX_UNITS);

export function spawnUnit(w: World, kind: number, x: number, y: number, kingdom: number, age: number): number {
  const u = w.units;
  let i = -1;
  if (u.free.length > 0) i = u.free.pop() as number;
  else if (u.count < u.cap) i = u.count++;
  if (i < 0) return -1;
  initUnit(w, i, kind, x, y, kingdom, age);
  // tx and ty are free for people: tx counts down a pregnancy, ty a cooldown after a birth
  u.tx[i] = 0;
  u.ty[i] = 0;
  seenT[i] = 0;
  soldier[i] = 0;
  // people placed by the god alternate between men and women, so a spawned group can always start a family
  if (kingdom < 0 && kind < 4) u.sex[i] = i & 1;
  return i;
}

export function releaseJob(w: World, i: number): void {
  const u = w.units;
  const job = u.job[i];
  if (job === JOB.NONE) return;
  const k = u.kingdom[i];
  if (job <= JOB.BUILD && k >= 0) {
    const kd = w.kingdoms[k];
    kd.workers[job] = Math.max(0, kd.workers[job] - 1);
    if (job === JOB.BUILD) {
      const it = kd.plan[u.target[i]];
      if (it && it.st === 1) {
        it.st = 0;
        kd.wood += it.w;
        kd.stone += it.s;
      }
    } else if (u.target[i] >= 0) {
      w.reserved[u.target[i]] = 0;
    }
  }
  u.job[i] = JOB.NONE;
  u.target[i] = -1;
  u.path[i] = null;
}

export function killUnit(w: World, i: number, cause: string): void {
  const u = w.units;
  if (u.alive[i] === 0) return;
  // the picture of the death: where, in whose colour, whether it was violent and whether it was an animal (see shared/fx.ts)
  if (u.kind[i] <= KIND.BEAR) {
    const kdOf = u.kingdom[i] >= 0 ? w.kingdoms[u.kingdom[i]] : null;
    const violent = cause === 'war' || cause === 'arrow' || cause === 'wolf' || cause === 'bear' || cause === 'wounds' || cause === 'smitten';
    pushFx(w, FX.DEATH, u.x[i], u.y[i], kdOf ? kdOf.color : 0, (violent ? 1 : 0) | (u.kind[i] >= KIND.SHEEP ? 2 : 0));
  }
  // a death in battle counts against the kingdom in every war it is fighting
  if ((cause === 'war' || cause === 'arrow') && u.kingdom[i] >= 0) noteDeath(u.kingdom[i]);
  releaseJob(w, i);
  u.alive[i] = 0;
  soldier[i] = 0;
  if (cause === 'war' || cause === 'arrow') warStats.kills++;
  u.path[i] = null;
  u.free.push(i);
  const k = u.kingdom[i];
  if (k >= 0 && cause !== 'old age' && u.kind[i] < 4) {
    const kd = w.kingdoms[k];
    if (w.tick - kd.lastPred > 150 && (cause === 'wolf' || cause === 'bear')) {
      kd.lastPred = w.tick;
      pushEvent(w, 'predator', 'A ' + cause + ' killed a villager of ' + kd.name, u.x[i], u.y[i], k);
    }
  }
}

function jobDuration(job: number): number {
  if (job === JOB.WOOD) return 4.5;
  if (job === JOB.STONE) return 6;
  if (job === JOB.FARM) return 6;
  return 3;
}

export function findNearest(w: World, x0: number, y0: number, mode: number, what: number, maxR: number, kd: Kingdom, minR: number = 0): number {
  const n = w.size;
  const cx = Math.floor(x0);
  const cy = Math.floor(y0);
  for (let r = minR; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= n) continue;
      const edge = Math.abs(dy) === r;
      const step = edge ? 1 : 2 * r;
      for (let dx = -r; dx <= r; dx += step === 0 ? 1 : step) {
        const x = cx + dx;
        if (x < 0 || x >= n) continue;
        const idx = y * n + x;
        const hit = mode === 0 ? w.res[idx] === what : w.bld[idx] === what;
        if (!hit || w.reserved[idx] === 1) continue;
        const ow = w.owner[idx];
        if (ow >= 0 && ow !== kd.id) continue;
        return idx;
      }
    }
  }
  return -1;
}

function setPath(w: World, i: number, path: Int32Array): void {
  const u = w.units;
  u.path[i] = path;
  u.pathI[i] = 0;
  u.state[i] = ST.WALK;
}

function approach(w: World, i: number, idx: number, adjacentOnly: boolean): Int32Array | null {
  const u = w.units;
  const n = w.size;
  const sx = Math.floor(u.x[i]);
  const sy = Math.floor(u.y[i]);
  const gx = idx % n;
  const gy = (idx - gx) / n;
  const mount = u.kind[i] === KIND.DWARF;
  w.pathBudget--;
  if (adjacentOnly && Math.abs(sx - gx) <= 1 && Math.abs(sy - gy) <= 1) return new Int32Array(0);
  if (!adjacentOnly && isWalkable(w, idx, mount)) return findPath(w, sx, sy, gx, gy, mount, 3000);
  let best = -1;
  let bd = 1e9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = gx + dx;
      const ny = gy + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      if (!isWalkable(w, ny * n + nx, mount)) continue;
      const d = (nx - sx) * (nx - sx) + (ny - sy) * (ny - sy);
      if (d < bd) {
        bd = d;
        best = ny * n + nx;
      }
    }
  }
  if (best < 0) return null;
  const bx = best % n;
  return findPath(w, sx, sy, bx, (best - bx) / n, mount, 3000);
}

// plan items that builders could not reach: skipped until a tick, and given up after many failures (walls and the keep never are)
const noRoute = new Map<number, number>();
const noRouteHits = new Map<number, number>();
let routeWorld: World | null = null;

function routeKey(kd: Kingdom, p: number): number {
  return kd.id * 1000000 + p;
}

function routeBlocked(w: World, kd: Kingdom, p: number): boolean {
  if (routeWorld !== w) {
    routeWorld = w;
    noRoute.clear();
    noRouteHits.clear();
  }
  const until = noRoute.get(routeKey(kd, p));
  return until !== undefined && w.tick < until;
}

function clearNoRoute(kd: Kingdom, p: number): void {
  noRouteHits.delete(routeKey(kd, p));
}

function markNoRoute(w: World, kd: Kingdom, p: number): void {
  const k = routeKey(kd, p);
  const hits = (noRouteHits.get(k) || 0) + 1;
  noRouteHits.set(k, hits);
  const t = kd.plan[p].t;
  const fixed = t === B.PALISADE || t === B.WALL || t === B.GATE || t === B.KEEP;
  if (hits >= 6 && !fixed) {
    kd.plan[p].st = 3;
    noRouteHits.delete(k);
    noRoute.delete(k);
  } else {
    noRoute.set(k, w.tick + 600);
  }
}

// how far a stone worker looks for rock close to the village, and how far he looks when there is none close by, before he digs iron instead
const ROCK_NEAR = 24;
const ROCK_FAR = 48;

function tryAssign(w: World, i: number, kd: Kingdom, job: number): boolean {
  const u = w.units;
  if (w.pathBudget <= 0) {
    u.timer[i] = 0.2;
    return true;
  }
  const x = u.x[i];
  const y = u.y[i];
  let target = -1;
  let adjacent = false;
  if (job === JOB.WOOD) {
    target = findNearest(w, x, y, 0, R.TREE, 16, kd);
    if (target < 0) kd.noWoodUntil = w.tick + 200;
  } else if (job === JOB.STONE) {
    // copper, gold and gems that lie close by are dug now and then, and when there is no stone left to dig
    let ore = -1;
    for (const o of ORES) {
      ore = findNearest(w, x, y, 0, o, 12, kd);
      if (ore >= 0) break;
    }
    if (ore >= 0 && w.rng.chance(0.4)) {
      target = ore;
    } else {
      target = findNearest(w, x, y, 0, R.ROCK, ROCK_NEAR, kd);
      // no rock close by: real stone farther away is better than digging iron (the quarry and the stone count only need the workers, but the castle needs the stone)
      if (target < 0) target = findNearest(w, x, y, 0, R.ROCK, ROCK_FAR, kd);
      if (target < 0) target = findNearest(w, x, y, 0, R.IRON, ROCK_NEAR, kd);
      if (target < 0) target = ore;
    }
    if (target < 0) kd.noStoneUntil = w.tick + 300;
  } else if (job === JOB.FARM) {
    // go to a different field than the one we are standing on, so farmers move between fields
    target = findNearest(w, x, y, 1, B.FARM, 22, kd, 2);
    if (target < 0) target = findNearest(w, x, y, 1, B.FARM, 22, kd, 0);
  } else if (job === JOB.BUILD) {
    let bi = -1;
    let path: Int32Array | null = null;
    // an item nobody can walk to is set aside for a while, so it cannot hold up the rest of the queue
    for (let attempt = 0; attempt < 3 && !path; attempt++) {
      bi = -1;
      let bd = 1e9;
      for (let p = 0; p < kd.plan.length; p++) {
        const it = kd.plan[p];
        if (it.st !== 0 || kd.wood < it.w || kd.stone < it.s || !rebuildReady(w, kd, p) || routeBlocked(w, kd, p)) continue;
        if (!canBuildAt(w, it.x, it.y, it.t, it.v)) {
          it.st = 3;
          continue;
        }
        // houses, fields and upgrades go before wall segments, so a village keeps growing while it builds its wall
        const d = (it.x - x) * (it.x - x) + (it.y - y) * (it.y - y) + (it.gen ? 0 : 5000) + rebuildFirst(w, kd, p);
        if (d < bd) {
          bd = d;
          bi = p;
        }
      }
      if (bi < 0) return false;
      const cand = kd.plan[bi];
      path = approach(w, i, cand.y * w.size + cand.x, true);
      if (path) clearNoRoute(kd, bi);
      else markNoRoute(w, kd, bi);
    }
    if (!path || bi < 0) return false;
    const it = kd.plan[bi];
    it.st = 1;
    kd.wood -= it.w;
    kd.stone -= it.s;
    u.target[i] = bi;
    u.job[i] = JOB.BUILD;
    kd.workers[JOB.BUILD]++;
    setPath(w, i, path);
    if (path.length === 0) startWork(w, i);
    return true;
  }
  if (target < 0) return false;
  const path = approach(w, i, target, adjacent);
  if (!path) {
    u.timer[i] = 1;
    return false;
  }
  w.reserved[target] = 1;
  u.target[i] = target;
  u.job[i] = job;
  kd.workers[job]++;
  setPath(w, i, path);
  if (path.length === 0) startWork(w, i);
  return true;
}

function startWork(w: World, i: number): void {
  const u = w.units;
  const job = u.job[i];
  // a person's traits and genes make the work quicker or slower (see modsOf in traits.ts)
  const pace = modsOf(w, i).work;
  u.state[i] = ST.WORK;
  u.path[i] = null;
  u.moving[i] = 0;
  if (job === JOB.BUILD) {
    const kd = w.kingdoms[u.kingdom[i]];
    const it = kd.plan[u.target[i]];
    u.timer[i] = (it ? it.work : 3) / pace;
  } else {
    u.timer[i] = jobDuration(job) / pace;
  }
}

function finishWork(w: World, i: number): void {
  const u = w.units;
  const job = u.job[i];
  const k = u.kingdom[i];
  const kd = w.kingdoms[k];
  const idx = u.target[i];
  const race = kd.race;
  if (job === JOB.WOOD) {
    if (w.res[idx] === R.TREE) {
      w.res[idx] = R.NONE;
      touch(w, idx);
      kd.wood += Math.round(3 * WOOD_MUL[race]);
    }
    w.reserved[idx] = 0;
  } else if (job === JOB.STONE) {
    const found = w.res[idx];
    if (found === R.ROCK) kd.stone += Math.round(2 * STONE_MUL[race]);
    else if (found === R.IRON) kd.iron += 1;
    else if (found === R.COPPER) kd.copper = (kd.copper || 0) + 1;
    else if (found === R.GOLD) kd.gold = (kd.gold || 0) + 1;
    else if (found === R.GEMS) kd.gems = (kd.gems || 0) + 1;
    w.res[idx] = R.NONE;
    touch(w, idx);
    w.reserved[idx] = 0;
  } else if (job === JOB.FARM) {
    kd.food += w.bvar[idx] === 1 ? 5 : 3;
    w.reserved[idx] = 0;
  } else if (job === JOB.BUILD) {
    completeBuild(w, kd, idx);
  }
  if (job >= JOB.WOOD && job <= JOB.BUILD) kd.workers[job] = Math.max(0, kd.workers[job] - 1);
  u.job[i] = JOB.NONE;
  u.target[i] = -1;
  u.state[i] = ST.IDLE;
  u.timer[i] = 0.2;
}

export function claimArea(w: World, kd: Kingdom, cx: number, cy: number, r: number): void {
  const n = w.size;
  for (let y = Math.max(0, cy - r); y <= Math.min(n - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(n - 1, cx + r); x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r * r) continue;
      const idx = y * n + x;
      if (w.owner[idx] !== -1 || w.type[idx] <= T.OCEAN) continue;
      w.owner[idx] = kd.id;
      touch(w, idx);
    }
  }
}

function completeBuild(w: World, kd: Kingdom, planIdx: number): void {
  const it = kd.plan[planIdx];
  if (!it || it.st !== 1) return;
  if (!canBuildAt(w, it.x, it.y, it.t, it.v)) {
    it.st = 3;
    kd.wood += it.w;
    kd.stone += it.s;
    return;
  }
  if (it.t === B.HOUSE && it.v === UPGRADE) {
    // one tier up for the whole 2x2 house (the tier lives above the two piece bits of bvar)
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const ti = (it.y + j) * w.size + it.x + i;
        if (w.bld[ti] === B.HOUSE && w.bvar[ti] >> 2 < 4) {
          w.bvar[ti] += 4;
          touch(w, ti);
        }
      }
    }
    it.st = 2;
    return;
  }
  const idx = it.y * w.size + it.x;
  w.bld[idx] = it.t;
  w.bvar[idx] = it.t === B.FARM ? (w.res[idx] === R.FERTILE ? 1 : 0) : it.v;
  w.res[idx] = R.NONE;
  w.owner[idx] = kd.id;
  touch(w, idx);
  it.st = 2;
  if (it.t === B.FARM) kd.farms++;
  if (it.t === B.STOCKPILE) kd.hasStockpile = true;
  claimArea(w, kd, it.x, it.y, 3);
  if (it.stage > 0 && it.stage > kd.stageDone) {
    let left = 0;
    for (const p of kd.plan) if (p.stage === it.stage && p.st < 2) left++;
    if (left === 0) {
      kd.stageDone = it.stage;
      const text = it.stage === 1 ? kd.name + ' finished its wooden palisade' : kd.name + ' completed its stone castle';
      pushEvent(w, 'stage', text, kd.cx, kd.cy, kd.id);
    }
  }
}

function moveAlong(w: World, i: number, speed: number): boolean {
  const u = w.units;
  const path = u.path[i];
  if (!path || u.pathI[i] >= path.length) return true;
  const n = w.size;
  const wp = path[u.pathI[i]];
  const wx = (wp % n) + 0.5;
  const wy = Math.floor(wp / n) + 0.5;
  const dx = wx - u.x[i];
  const dy = wy - u.y[i];
  const dist = Math.hypot(dx, dy);
  const step = speed * DT;
  u.moving[i] = 1;
  if (Math.abs(dx) > 0.02) u.face[i] = dx < 0 ? 1 : 0;
  if (dist <= step) {
    u.x[i] = wx;
    u.y[i] = wy;
    u.pathI[i]++;
    return u.pathI[i] >= path.length;
  }
  u.x[i] += (dx / dist) * step;
  u.y[i] += (dy / dist) * step;
  return false;
}

// a spot beside one of the kingdom's houses or on the village green, so idle people have somewhere to be
function routineSpot(w: World, kd: Kingdom): number[] | null {
  const r = w.rng.next();
  if (r < 0.3) {
    // a shift at one of the shops: stand on the street side of the building and work for a while
    for (let tries = 0; tries < 6 && kd.plan.length > 0; tries++) {
      const pi = w.rng.int(kd.plan.length);
      const p = kd.plan[pi];
      if (p.t < BX.WINDMILL || p.t > BX.TAVERN || p.st !== 2 || (p.v & 3) !== 0 || w.bld[p.y * w.size + p.x] !== p.t) continue;
      return [p.x + w.rng.int(2), p.y + 2, pi];
    }
  } else if (r < 0.6) {
    for (let tries = 0; tries < 6 && kd.plan.length > 0; tries++) {
      const p = kd.plan[w.rng.int(kd.plan.length)];
      if (p.t !== B.HOUSE || p.st !== 2 || p.v === UPGRADE || (p.v & 3) !== 0) continue;
      const side = w.rng.int(4);
      return [p.x + (side === 0 ? -1 : side === 1 ? 2 : w.rng.int(2)), p.y + (side === 2 ? -1 : side === 3 ? 2 : w.rng.int(2))];
    }
  } else if (r < 0.8) {
    return [Math.floor(kd.cx + w.rng.range(-3, 3)), Math.floor(kd.cy + w.rng.range(-3, 3))];
  }
  return null;
}

function wanderPerson(w: World, i: number, hx: number, hy: number, r: number, kd: Kingdom | null = null): void {
  const u = w.units;
  const n = w.size;
  if (w.pathBudget <= 0) {
    u.timer[i] = 0.3;
    return;
  }
  const mount = u.kind[i] === KIND.DWARF;
  for (let tries = 0; tries < 4; tries++) {
    let x = Math.floor(hx + w.rng.range(-r, r));
    let y = Math.floor(hy + w.rng.range(-r, r));
    let shop = -1;
    if (kd && tries < 2) {
      const spot = routineSpot(w, kd);
      if (spot) {
        x = spot[0];
        y = spot[1];
        if (spot.length > 2) shop = spot[2];
      }
    }
    if (x < 0 || y < 0 || x >= n || y >= n) continue;
    if (!isWalkable(w, y * n + x, mount)) continue;
    w.pathBudget--;
    const path = findPath(w, Math.floor(u.x[i]), Math.floor(u.y[i]), x, y, mount, 500);
    if (path && path.length > 0) {
      u.job[i] = JOB.WANDER;
      // a shop shift is marked in target as -2 minus the plan index of the shop
      u.target[i] = shop >= 0 ? -2 - shop : -1;
      setPath(w, i, path);
      return;
    }
  }
  u.timer[i] = w.rng.range(1, 3);
}

// someone who has not moved for a long while without working: free them from any building and send them somewhere
function unstick(w: World, i: number): void {
  const u = w.units;
  const n = w.size;
  releaseJob(w, i);
  u.state[i] = ST.IDLE;
  u.path[i] = null;
  const tx = Math.floor(u.x[i]);
  const ty = Math.floor(u.y[i]);
  if (SOLID[w.bld[ty * n + tx]] === 1) {
    for (let r = 1; r <= 4; r++) {
      let moved = false;
      for (let dy = -r; dy <= r && !moved; dy++) {
        for (let dx = -r; dx <= r && !moved; dx++) {
          const x = tx + dx;
          const y = ty + dy;
          if (x < 0 || y < 0 || x >= n || y >= n || !isWalkable(w, y * n + x, u.kind[i] === KIND.DWARF)) continue;
          u.x[i] = x + 0.5;
          u.y[i] = y + 0.5;
          moved = true;
        }
      }
      if (moved) break;
    }
  }
  u.timer[i] = 0;
  const k = u.kingdom[i];
  const kd = k >= 0 && w.kingdoms[k].alive ? w.kingdoms[k] : null;
  wanderPerson(w, i, u.x[i], u.y[i], 9, kd);
}

// which tool a villager on a shop shift swings: 1 axe, 2 pick, 3 hoe, 4 hammer
export function shopRole(w: World, i: number): number {
  const u = w.units;
  if (u.target[i] > -2 || u.kingdom[i] < 0) return 0;
  const p = w.kingdoms[u.kingdom[i]].plan[-2 - u.target[i]];
  if (!p) return 4;
  if (p.t === BX.SAWMILL) return 1;
  if (p.t === BX.QUARRY || p.t === BX.MINE) return 2;
  if (p.t === BX.WINDMILL || p.t === BX.GRANARY || p.t === BX.BREWERY) return 3;
  return 4;
}

function walkableNear(w: World, x: number, y: number, mount: boolean): number[] | null {
  const n = w.size;
  for (let r = 0; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < n && yy < n && isWalkable(w, yy * n + xx, mount)) return [xx, yy];
      }
    }
  }
  return null;
}

// soldiers walk in short legs of six tiles so they keep up with a moving enemy
function chase(w: World, i: number, gx: number, gy: number): void {
  const u = w.units;
  const mount = u.kind[i] === KIND.DWARF;
  w.pathBudget--;
  const goal = walkableNear(w, gx, gy, mount);
  const path = goal ? findPath(w, Math.floor(u.x[i]), Math.floor(u.y[i]), goal[0], goal[1], mount, 2500) : null;
  if (path && path.length > 0) {
    u.job[i] = JOB.WANDER;
    u.target[i] = -1;
    setPath(w, i, path.length > 6 ? path.slice(0, 6) : path);
  } else {
    u.timer[i] = 1;
  }
}

// A cowardly soldier whose health has fallen below this share of the most his kind can have leaves the fight in a war and runs for home.
// A brave soldier never loses heart when his general falls: he goes on fighting while the rest of the army scatters (see isRouting in war.ts).
const COWARD_HEALTH = 0.4;

function soldierDecide(w: World, i: number, kd: Kingdom): void {
  const u = w.units;
  if (w.pathBudget <= 0) {
    u.timer[i] = 0.2;
    return;
  }
  // an army that lost its general runs for home and does not fight back until it has rallied (the brave stay and fight)
  if (isRouting(w, kd.id) && !hasTrait(w, i, TRAIT.BRAVE)) {
    const away = Math.hypot(kd.cx - u.x[i], kd.cy - u.y[i]);
    if (away > 3) chase(w, i, kd.cx, kd.cy);
    else u.timer[i] = 1;
    return;
  }
  const foes = enemiesOf(kd.id);
  // a cowardly soldier who is badly hurt runs for home while the war lasts
  if (foes.length > 0 && u.hp[i] < KIND_HP[u.kind[i]] * COWARD_HEALTH && hasTrait(w, i, TRAIT.COWARDLY)) {
    const away = Math.hypot(kd.cx - u.x[i], kd.cy - u.y[i]);
    if (away > 3) chase(w, i, kd.cx, kd.cy);
    else u.timer[i] = 1;
    return;
  }
  if (foes.length > 0) {
    let best = -1;
    let bd = 26 * 26;
    queryNear(w, u.x[i], u.y[i], 26, (j: number) => {
      if (u.alive[j] === 0 || u.kind[j] >= 4 || foes.indexOf(u.kingdom[j]) < 0) return;
      const d = (u.x[j] - u.x[i]) * (u.x[j] - u.x[i]) + (u.y[j] - u.y[i]) * (u.y[j] - u.y[i]);
      if (d < bd) {
        bd = d;
        best = j;
      }
    });
    if (best >= 0) {
      if (bd < 1.5 * 1.5) hit(w, i, best);
      else chase(w, i, Math.floor(u.x[best]), Math.floor(u.y[best]));
      return;
    }
    // nobody in sight: the army gathers round its general, who waits at home until most of his soldiers are with him
    const gen = generalOf(kd.id);
    if (gen >= 0 && !armyGathered(kd.id)) {
      if (gen === i) wanderPerson(w, i, kd.cx, kd.cy, 3, kd);
      else if (Math.hypot(u.x[gen] - u.x[i], u.y[gen] - u.y[i]) > 4) chase(w, i, Math.floor(u.x[gen]), Math.floor(u.y[gen]));
      else u.timer[i] = 1;
      return;
    }
    // on the march, a soldier who has fallen far behind catches up with the general
    if (gen >= 0 && gen !== i && Math.hypot(u.x[gen] - u.x[i], u.y[gen] - u.y[i]) > 12) {
      chase(w, i, Math.floor(u.x[gen]), Math.floor(u.y[gen]));
      return;
    }
    // then march on the nearest enemy village
    let target: Kingdom | null = null;
    let td = 1e9;
    for (const f of foes) {
      const ek = w.kingdoms[f];
      const d = Math.hypot(ek.cx - u.x[i], ek.cy - u.y[i]);
      if (ek.alive && d < td) {
        td = d;
        target = ek;
      }
    }
    if (target) {
      chase(w, i, target.cx, target.cy);
      return;
    }
  }
  // peacetime: stand guard around the village
  wanderPerson(w, i, kd.cx, kd.cy, 5, kd);
}

// How far from the middle of the village an idle grown-up walks: a wanderer roams far, a content person stays close, everyone else as before.
const ROAM_WANDERER = 16;
const ROAM_CONTENT = 4;
const ROAM_PLAIN = 6;

function roamOf(w: World, i: number): number {
  if (hasTrait(w, i, TRAIT.WANDERER)) return ROAM_WANDERER;
  if (hasTrait(w, i, TRAIT.CONTENT)) return ROAM_CONTENT;
  return ROAM_PLAIN;
}

function decide(w: World, i: number): void {
  const u = w.units;
  if (u.timer[i] > 0) {
    u.timer[i] -= DT;
    return;
  }
  const k = u.kingdom[i];
  if (k < 0 || !w.kingdoms[k].alive) {
    wanderPerson(w, i, u.x[i], u.y[i], 7);
    return;
  }
  const kd = w.kingdoms[k];
  if (soldier[i] === 1) {
    soldierDecide(w, i, kd);
    return;
  }
  if (u.age[i] < ADULT_AGE) {
    wanderPerson(w, i, kd.cx, kd.cy, 5, kd);
    return;
  }
  const jobs = [JOB.BUILD, JOB.FARM, JOB.WOOD, JOB.STONE];
  const scored: number[][] = [];
  for (const j of jobs) {
    const s = kd.score[j] / (1 + kd.workers[j] * 0.6);
    if (s > 0.15) scored.push([s, j]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  for (const sj of scored) {
    if (tryAssign(w, i, kd, sj[1])) return;
  }
  wanderPerson(w, i, kd.cx, kd.cy, roamOf(w, i), kd);
}

function updatePerson(w: World, i: number): void {
  const u = w.units;
  const st = u.state[i];
  u.moving[i] = 0;
  // every 20 seconds compare with where this person was last time; anyone who is not working and has not moved is unstuck
  if ((w.tick + i) % 200 === 0) {
    const moved = Math.hypot(u.x[i] - seenX[i], u.y[i] - seenY[i]);
    if (st !== ST.WORK && st !== ST.FIGHT && seenT[i] > 0 && w.tick - seenT[i] < 500 && moved < 0.4) unstick(w, i);
    seenX[i] = u.x[i];
    seenY[i] = u.y[i];
    seenT[i] = w.tick;
  }
  if (st === ST.FIGHT) {
    u.timer[i] -= DT;
    u.bubble[i] = BUB.FIGHT;
    if (u.timer[i] <= 0) u.state[i] = ST.IDLE;
    return;
  }
  if (st === ST.IDLE) {
    decide(w, i);
  } else if (st === ST.WALK) {
    const path = u.path[i];
    if (path && u.pathI[i] < path.length && SOLID[w.bld[path[u.pathI[i]]]] === 1) {
      releaseJob(w, i);
      u.state[i] = ST.IDLE;
      u.timer[i] = 0.2;
      return;
    }
    if (moveAlong(w, i, KIND_SPEED[u.kind[i]] * modsOf(w, i).speed)) {
      const job = u.job[i];
      if (job >= JOB.WOOD && job <= JOB.BUILD) startWork(w, i);
      else if (job === JOB.WANDER && u.target[i] <= -2) {
        u.state[i] = ST.WORK;
        u.path[i] = null;
        u.moving[i] = 0;
        u.timer[i] = w.rng.range(10, 20);
      } else {
        u.job[i] = JOB.NONE;
        u.state[i] = ST.IDLE;
        u.timer[i] = soldier[i] === 1 ? 0.2 : w.rng.range(1, 4);
      }
    }
  } else if (st === ST.WORK) {
    u.timer[i] -= DT;
    if (u.timer[i] <= 0) finishWork(w, i);
  }
  const job = u.job[i];
  if (u.state[i] !== ST.IDLE) {
    if (job === JOB.WOOD) u.bubble[i] = BUB.WOOD;
    else if (job === JOB.STONE) u.bubble[i] = BUB.STONE;
    else if (job === JOB.FARM) u.bubble[i] = BUB.FARM;
    else if (job === JOB.BUILD) u.bubble[i] = BUB.BUILD;
    else if (job === JOB.WANDER && u.state[i] === ST.WORK) {
      const role = shopRole(w, i);
      u.bubble[i] = role === 1 ? BUB.WOOD : role === 2 ? BUB.STONE : role === 3 ? BUB.FARM : BUB.BUILD;
    }
  }
  if (u.hunger[i] > 75) u.bubble[i] = BUB.HUNGRY;
}

function animalWalkable(w: World, x: number, y: number): boolean {
  const n = w.size;
  if (x < 0 || y < 0 || x >= n || y >= n) return false;
  const idx = Math.floor(y) * n + Math.floor(x);
  const t = w.type[idx];
  if (t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN) return false;
  return SOLID[w.bld[idx]] === 0;
}

function moveDirect(w: World, i: number, tx: number, ty: number, speed: number): boolean {
  const u = w.units;
  const dx = tx - u.x[i];
  const dy = ty - u.y[i];
  const dist = Math.hypot(dx, dy);
  const step = speed * DT;
  u.moving[i] = 1;
  if (Math.abs(dx) > 0.02) u.face[i] = dx < 0 ? 1 : 0;
  if (dist <= step) {
    u.x[i] = tx;
    u.y[i] = ty;
    return true;
  }
  const nx = u.x[i] + (dx / dist) * step;
  const ny = u.y[i] + (dy / dist) * step;
  if (animalWalkable(w, nx, ny)) {
    u.x[i] = nx;
    u.y[i] = ny;
    return false;
  }
  if (animalWalkable(w, nx, u.y[i])) {
    u.x[i] = nx;
    return false;
  }
  if (animalWalkable(w, u.x[i], ny)) {
    u.y[i] = ny;
    return false;
  }
  return true;
}

// the one in command takes a third less damage than the soldiers he leads
function guard(w: World, i: number): number {
  const k = w.units.kingdom[i];
  return k >= 0 && generalOf(k) === i ? 0.7 : 1;
}

// how hard a person hits and how much it takes to bring them down, from their traits and genes (see modsOf in traits.ts); animals have neither
function power(w: World, i: number): number {
  return w.units.kind[i] < 4 ? modsOf(w, i).damage : 1;
}

function toughness(w: World, i: number): number {
  return w.units.kind[i] < 4 ? modsOf(w, i).health : 1;
}

function hit(w: World, a: number, b: number): void {
  const u = w.units;
  // soldiers hit harder and take less damage; a general and the soldiers near him hit harder still
  const ca = soldier[a] === 1 ? commandBonus(w, a) : 1;
  const cb = soldier[b] === 1 ? commandBonus(w, b) : 1;
  u.hp[b] -= (KIND_DMG[u.kind[a]] * (soldier[a] === 1 ? 2.2 : 1) * (soldier[b] === 1 ? 0.6 : 1) * ca * guard(w, b) * DT * power(w, a)) / toughness(w, b);
  u.hp[a] -= (KIND_DMG[u.kind[b]] * (soldier[b] === 1 ? 2.2 : 1) * (soldier[a] === 1 ? 0.6 : 1) * cb * guard(w, a) * DT * 0.8 * power(w, b)) / toughness(w, a);
  u.bubble[a] = BUB.FIGHT;
  u.bubble[b] = BUB.FIGHT;
  // the attacker turns to face the one it hits
  if (Math.abs(u.x[b] - u.x[a]) > 0.05) u.face[a] = u.x[b] < u.x[a] ? 1 : 0;
  if (u.kind[b] < 4) {
    if (u.state[b] !== ST.FIGHT) releaseJob(w, b);
    u.state[b] = ST.FIGHT;
    u.timer[b] = 0.6;
  } else if (u.state[b] !== ST.FLEE) {
    u.state[b] = ST.FLEE;
    u.timer[b] = 2.5;
    const dx = u.x[b] - u.x[a];
    const dy = u.y[b] - u.y[a];
    const d = Math.max(0.1, Math.hypot(dx, dy));
    u.tx[b] = u.x[b] + (dx / d) * 6;
    u.ty[b] = u.y[b] + (dy / d) * 6;
  }
  if (u.hp[b] <= 0) {
    const cause = u.kind[a] === KIND.WOLF ? 'wolf' : u.kind[a] === KIND.BEAR ? 'bear' : u.kind[a] < 4 ? 'war' : 'wounds';
    killUnit(w, b, cause);
    // a person who kills a person in battle may be hardened by it
    if (u.kind[a] < 4 && u.kind[b] < 4 && chanceOf(w, a, 19, 0.1)) gainTrait(w, a, TRAIT.BRAVE, 'in battle');
    u.hunger[a] = Math.max(0, u.hunger[a] - 60);
    u.state[a] = ST.IDLE;
    u.target[a] = -1;
    u.timer[a] = u.kind[a] < 4 ? 0.3 : 3;
  }
}

function updateAnimal(w: World, i: number): void {
  const u = w.units;
  const kind = u.kind[i];
  const st = u.state[i];
  u.moving[i] = 0;
  const speed = KIND_SPEED[kind];
  if (st === ST.FLEE) {
    u.timer[i] -= DT;
    moveDirect(w, i, u.tx[i], u.ty[i], speed * 1.3);
    if (u.timer[i] <= 0) u.state[i] = ST.IDLE;
    return;
  }
  if (u.timer[i] <= 0 && st === ST.IDLE && w.tick % 5 === 0 && w.rng.chance(kind === KIND.SHEEP ? 0.02 : 0.01) && (kind === KIND.SHEEP || u.hunger[i] < 30)) {
    let near = 0;
    queryNear(w, u.x[i], u.y[i], 6, (j: number) => {
      if (u.kind[j] === kind) near++;
    });
    if (near < (kind === KIND.SHEEP ? 8 : 3) && w.units.count - w.units.free.length < 1800) {
      spawnUnit(w, kind, u.x[i] + w.rng.range(-1, 1), u.y[i] + w.rng.range(-1, 1), -1, 0);
    }
  }
  if (kind !== KIND.SHEEP) {
    u.hunger[i] += KIND_HUNGER[kind] * DT;
    if (u.hunger[i] > 120) u.hp[i] -= 0.5 * DT;
    if (st === ST.FIGHT) {
      const t = u.target[i];
      if (t < 0 || u.alive[t] === 0) {
        u.state[i] = ST.IDLE;
        return;
      }
      const dx = u.x[t] - u.x[i];
      const dy = u.y[t] - u.y[i];
      const d = Math.hypot(dx, dy);
      if (d > 14) {
        u.state[i] = ST.IDLE;
        u.target[i] = -1;
        return;
      }
      if (d < 0.9) hit(w, i, t);
      else moveDirect(w, i, u.x[t], u.y[t], speed * 1.1);
      return;
    }
    if (u.hunger[i] > 35 && st === ST.IDLE && u.timer[i] <= 0) {
      let best = -1;
      let bd = 1e9;
      queryNear(w, u.x[i], u.y[i], 9, (j: number) => {
        const kj = u.kind[j];
        if (u.alive[j] === 0 || kj === KIND.WOLF || kj === KIND.BEAR) return;
        const d = (u.x[j] - u.x[i]) * (u.x[j] - u.x[i]) + (u.y[j] - u.y[i]) * (u.y[j] - u.y[i]);
        if (d < bd) {
          bd = d;
          best = j;
        }
      });
      if (best >= 0) {
        u.target[i] = best;
        u.state[i] = ST.FIGHT;
        return;
      }
      u.timer[i] = 2;
    }
  }
  if (st === ST.IDLE) {
    u.timer[i] -= DT;
    if (u.timer[i] <= 0) {
      u.tx[i] = u.x[i] + w.rng.range(-5, 5);
      u.ty[i] = u.y[i] + w.rng.range(-5, 5);
      u.state[i] = ST.WALK;
    }
  } else if (st === ST.WALK) {
    if (moveDirect(w, i, u.tx[i], u.ty[i], speed * 0.6)) {
      u.state[i] = ST.IDLE;
      u.timer[i] = w.rng.range(1, 5);
    }
  }
}

export function updateUnit(w: World, i: number): void {
  const u = w.units;
  const kind = u.kind[i];
  u.age[i] += DT / YEAR_SEC;
  // animals never die of old age
  if (kind < 4 && u.age[i] > u.maxAge[i]) {
    killUnit(w, i, 'old age');
    return;
  }
  const idx = tileOf(w, u.x[i], u.y[i]);
  const tt = w.type[idx];
  let cause = 'wounds';
  if (tt <= T.OCEAN) {
    u.hp[i] -= 8 * DT;
    cause = 'drowned';
  } else if (tt === T.LAVA) {
    u.hp[i] -= 20 * DT;
    cause = 'lava';
  }
  u.bubble[i] = 0;
  if (kind < 4) {
    const k = u.kingdom[i];
    u.hunger[i] += KIND_HUNGER[kind] * DT;
    if (u.hunger[i] > 60) {
      if (k >= 0 && w.kingdoms[k].alive) {
        const kd = w.kingdoms[k];
        if (kd.food >= 1) {
          kd.food -= 1;
          u.hunger[i] = 0;
        }
      } else if (k < 0) {
        u.hunger[i] = 50;
      }
    }
    if (u.hunger[i] > 100) {
      u.hp[i] -= 1.2 * DT;
      cause = 'starvation';
    }
  }
  if (u.hp[i] <= 0) {
    killUnit(w, i, cause);
    return;
  }
  if (kind < 4) updatePerson(w, i);
  else updateAnimal(w, i);
}
