import { B, T, KIND, ADULT_AGE } from '../shared/constants';
import { findPath, isSea } from './pathfind';
import { planMap } from './castle';
import { spawnUnit, killUnit } from './units';
import { pushEvent } from './world';
import { tradeOre } from './trade';
import type { World, Kingdom } from './world';

// Boat jobs live in u.job as 10 + phase so the villager job bookkeeping never touches them.
const IDLE_PHASE = 10;
const OUT = 11;
const WORKING = 12;
const BACK = 13;
const VOYAGE_COOLDOWN = 2400;

export interface Port {
  kingdom: number;
  idx: number;
  harbor: boolean;
}

function inMap(w: World, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < w.size && y < w.size;
}

function seaAt(w: World, x: number, y: number): boolean {
  return inMap(w, x, y) && isSea(w, y * w.size + x);
}

// every finished dock or harbor in the world
export function portsOf(w: World): Port[] {
  const out: Port[] = [];
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    for (const p of kd.plan) {
      if ((p.t === B.FISHDOCK || p.t === B.HARBOR) && p.st === 2) {
        const idx = p.y * w.size + p.x;
        if (w.bld[idx] === p.t) out.push({ kingdom: kd.id, idx, harbor: p.t === B.HARBOR });
      }
    }
  }
  return out;
}

// the sea tile a dock opens onto (its pier points east), or -1
export function moorage(w: World, idx: number): number {
  const x = idx % w.size;
  const y = (idx - x) / w.size;
  return seaAt(w, x + 1, y) ? y * w.size + x + 1 : -1;
}

function coastFits(w: World, kd: Kingdom, x: number, y: number, harbor: boolean, pm: Record<number, number>): boolean {
  if (!inMap(w, x, y)) return false;
  const n = w.size;
  const idx = y * n + x;
  const t = w.type[idx];
  if ((t !== T.SAND && t !== T.GRASS) || w.bld[idx] !== B.NONE || pm[idx] !== undefined) return false;
  const ow = w.owner[idx];
  if (ow >= 0 && ow !== kd.id) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx !== 0 || dy !== 0) && inMap(w, x + dx, y + dy) && w.bld[(y + dy) * n + x + dx] !== B.NONE) return false;
    }
  }
  const reach = harbor ? 3 : 2;
  for (let k = 1; k <= reach; k++) if (!seaAt(w, x + k, y)) return false;
  if (harbor && (!seaAt(w, x + 1, y - 1) || !seaAt(w, x + 1, y + 1))) return false;
  return true;
}

function pickCoast(w: World, kd: Kingdom, harbor: boolean, pm: Record<number, number>): number {
  let best = -1;
  let bestScore = 1e9;
  for (let dy = -26; dy <= 26; dy++) {
    for (let dx = -26; dx <= 26; dx++) {
      const x = kd.cx + dx;
      const y = kd.cy + dy;
      if (!coastFits(w, kd, x, y, harbor, pm)) continue;
      const score = Math.hypot(dx, dy) + w.rng.next() * 2;
      if (score < bestScore) {
        bestScore = score;
        best = y * w.size + x;
      }
    }
  }
  return best;
}

function planPorts(w: World, kd: Kingdom): void {
  let docks = 0;
  let harbors = 0;
  let pending = false;
  for (const p of kd.plan) {
    if (p.t !== B.FISHDOCK && p.t !== B.HARBOR) continue;
    if (p.st < 2) pending = true;
    else if (w.bld[p.y * w.size + p.x] === p.t) {
      if (p.t === B.HARBOR) harbors++;
      else docks++;
    }
  }
  if (pending) return;
  const wantDock = docks === 0 ? kd.pop >= 10 && kd.wood >= 15 : docks === 1 && harbors > 0 && kd.pop >= 60 && kd.wood >= 25;
  if (wantDock) {
    const spot = pickCoast(w, kd, false, planMap(w, kd));
    if (spot >= 0) kd.plan.push({ t: B.FISHDOCK, v: 0, x: spot % w.size, y: Math.floor(spot / w.size), w: 10, s: 0, work: 8, st: 0, stage: 0, gen: true });
    return;
  }
  if (docks >= 1 && harbors === 0 && kd.stageDone >= 1 && kd.pop >= 30 && kd.wood >= 25 && kd.stone >= 8) {
    const spot = pickCoast(w, kd, true, planMap(w, kd));
    if (spot >= 0) kd.plan.push({ t: B.HARBOR, v: 0, x: spot % w.size, y: Math.floor(spot / w.size), w: 20, s: 6, work: 12, st: 0, stage: 0, gen: true });
  }
}

function ensureBoats(w: World, kd: Kingdom, ports: Port[]): void {
  const mine = ports.filter((p) => p.kingdom === kd.id);
  if (mine.length === 0) return;
  const harbors = mine.filter((p) => p.harbor);
  const want = [mine.length, harbors.length, harbors.length > 0 && kd.pop >= 40 ? 1 : 0];
  const have = [0, 0, 0];
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 1 && u.kind[i] >= KIND.FISHBOAT && u.kingdom[i] === kd.id) have[u.kind[i] - KIND.FISHBOAT]++;
  }
  for (let k = 0; k < 3; k++) {
    if (have[k] >= want[k]) continue;
    const pool = k === 0 ? mine : harbors;
    const port = pool[w.rng.int(pool.length)];
    const m = moorage(w, port.idx);
    if (m < 0) continue;
    const i = spawnUnit(w, KIND.FISHBOAT + k, (m % w.size) + 0.5, Math.floor(m / w.size) + 0.5, kd.id, 0);
    if (i < 0) continue;
    u.target[i] = port.idx;
    u.job[i] = IDLE_PHASE;
    u.state[i] = 0;
    u.timer[i] = 2;
    u.look[i] = 0;
    u.age[i] = 0;
    u.hunger[i] = -1;
  }
}

export function updatePorts(w: World): void {
  const ports = portsOf(w);
  for (const kd of w.kingdoms) {
    if (!kd.alive) continue;
    planPorts(w, kd);
    ensureBoats(w, kd, ports);
  }
}

function sailPath(w: World, i: number, tx: number, ty: number, maxNodes: number): Int32Array | null {
  const u = w.units;
  return findPath(w, Math.floor(u.x[i]), Math.floor(u.y[i]), tx, ty, false, maxNodes, true);
}

function setCourse(w: World, i: number, path: Int32Array, phase: number): void {
  const u = w.units;
  u.path[i] = path;
  u.pathI[i] = 0;
  u.state[i] = 1;
  u.job[i] = phase;
}

function sail(w: World, i: number, speed: number): boolean {
  const u = w.units;
  const path = u.path[i];
  if (!path || u.pathI[i] >= path.length) return true;
  const n = w.size;
  const wp = path[u.pathI[i]];
  if (!isSea(w, wp)) {
    u.path[i] = null;
    return true;
  }
  const wx = (wp % n) + 0.5;
  const wy = Math.floor(wp / n) + 0.5;
  const dx = wx - u.x[i];
  const dy = wy - u.y[i];
  const dist = Math.hypot(dx, dy);
  const step = speed * 0.1;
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

function goHome(w: World, i: number): boolean {
  const u = w.units;
  const m = moorage(w, u.target[i]);
  if (m < 0) return false;
  const path = sailPath(w, i, m % w.size, Math.floor(m / w.size), 8000);
  if (!path) return false;
  setCourse(w, i, path, BACK);
  return true;
}

function startFishing(w: World, i: number): boolean {
  const u = w.units;
  const n = w.size;
  const hx = u.target[i] % n;
  const hy = Math.floor(u.target[i] / n);
  for (let tries = 0; tries < 5; tries++) {
    const a = w.rng.next() * Math.PI * 2;
    const r = w.rng.range(5, 13);
    const tx = Math.round(hx + 1 + Math.cos(a) * r);
    const ty = Math.round(hy + Math.sin(a) * r);
    if (!seaAt(w, tx, ty)) continue;
    const path = sailPath(w, i, tx, ty, 1500);
    if (path && path.length > 0) {
      setCourse(w, i, path, OUT);
      return true;
    }
  }
  return false;
}

function startTrade(w: World, i: number): boolean {
  const u = w.units;
  const home = u.target[i];
  const others = portsOf(w).filter((p) => p.idx !== home);
  if (others.length === 0) return false;
  const foreign = others.filter((p) => p.kingdom !== u.kingdom[i]);
  const pool = foreign.length > 0 ? foreign : others;
  const dest = pool[w.rng.int(pool.length)];
  const m = moorage(w, dest.idx);
  if (m < 0) return false;
  const path = sailPath(w, i, m % w.size, Math.floor(m / w.size), 8000);
  if (!path || path.length === 0) return false;
  u.hunger[i] = dest.idx;
  setCourse(w, i, path, OUT);
  return true;
}

function nearestCenter(w: World, x: number, y: number): number {
  let d = 1e9;
  for (const k of w.kingdoms) if (k.alive) d = Math.min(d, Math.hypot(k.cx - x, k.cy - y));
  return d;
}

// a new kingdom needs 34 tiles to its neighbours and may settle up to 8 tiles from where the settlers land
function landingFor(w: World, i: number): number[] | null {
  const u = w.units;
  const n = w.size;
  for (let tries = 0; tries < 150; tries++) {
    const x = w.rng.int(n);
    const y = w.rng.int(n);
    const idx = y * n + x;
    const t = w.type[idx];
    if (t !== T.SAND && t !== T.GRASS && t !== T.FOREST) continue;
    if (w.owner[idx] >= 0 || w.bld[idx] !== B.NONE || nearestCenter(w, x, y) < 42) continue;
    let sea = -1;
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (seaAt(w, x + d[0], y + d[1])) sea = (y + d[1]) * n + x + d[0];
    if (sea < 0) continue;
    let land = 0;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (inMap(w, x + dx, y + dy) && w.type[(y + dy) * n + x + dx] > T.OCEAN && w.type[(y + dy) * n + x + dx] !== T.MOUNTAIN) land++;
    if (land < 60) continue;
    const path = sailPath(w, i, sea % n, Math.floor(sea / n), 9000);
    if (path && path.length > 0) {
      u.hunger[i] = idx;
      setCourse(w, i, path, OUT);
      return [sea, idx];
    }
  }
  return null;
}

function startVoyage(w: World, i: number, kd: Kingdom): boolean {
  const u = w.units;
  const people: number[] = [];
  for (let j = 0; j < u.count; j++) {
    if (u.alive[j] === 1 && u.kind[j] < 4 && u.kingdom[j] === kd.id && u.age[j] >= ADULT_AGE && u.state[j] !== 2) people.push(j);
  }
  const women = people.filter((j) => u.sex[j] === 1);
  const men = people.filter((j) => u.sex[j] === 0);
  if (women.length < 3 || men.length < 3) return false;
  if (!landingFor(w, i)) return false;
  const crew = [men[0], women[0], women[1]];
  for (const j of crew) killUnit(w, j, 'sailed');
  u.look[i] = 3;
  return true;
}

function arrive(w: World, i: number, kd: Kingdom): void {
  const u = w.units;
  const kind = u.kind[i];
  const phase = u.job[i];
  const homeIsHarbor = w.bld[u.target[i]] === B.HARBOR;
  if (kind === KIND.FISHBOAT) {
    if (phase === OUT) {
      u.state[i] = 2;
      u.job[i] = WORKING;
      u.timer[i] = 8;
    } else {
      kd.food += homeIsHarbor ? 9 : 6;
      u.state[i] = 0;
      u.job[i] = IDLE_PHASE;
      u.timer[i] = 4;
    }
  } else if (kind === KIND.TRADESHIP) {
    if (phase === OUT) {
      const dest = w.units.hunger[i];
      const owner = dest >= 0 ? w.owner[dest] : -1;
      if (owner >= 0 && w.kingdoms[owner].alive) {
        w.kingdoms[owner].food += 4;
        w.kingdoms[owner].wood += 3;
        // the ship also sells ore to a foreign port: no ore, no sale
        if (owner !== kd.id) tradeOre(w, kd, w.kingdoms[owner]);
      }
      if (!goHome(w, i)) {
        u.state[i] = 0;
        u.job[i] = IDLE_PHASE;
        u.timer[i] = 10;
      }
    } else {
      kd.stone += 3;
      kd.food += 2;
      u.state[i] = 0;
      u.job[i] = IDLE_PHASE;
      u.timer[i] = 8;
    }
  } else {
    if (phase === OUT && u.look[i] > 0) {
      const land = u.hunger[i];
      const n = w.size;
      const lx = land % n;
      const ly = Math.floor(land / n);
      for (let k = 0; k < u.look[i]; k++) spawnUnit(w, kd.race, lx + 0.5 + w.rng.range(-0.8, 0.8), ly + 0.5 + w.rng.range(-0.8, 0.8), -1, w.rng.range(16, 30));
      pushEvent(w, 'settle', 'Settlers of ' + kd.name + ' landed on a new shore', lx, ly, kd.id);
      u.look[i] = 0;
      u.age[i] = VOYAGE_COOLDOWN;
      if (!goHome(w, i)) {
        u.state[i] = 0;
        u.job[i] = IDLE_PHASE;
      }
    } else {
      u.state[i] = 0;
      u.job[i] = IDLE_PHASE;
      u.timer[i] = 6;
    }
  }
}

export function updateBoat(w: World, i: number): void {
  const u = w.units;
  const kind = u.kind[i];
  u.moving[i] = 0;
  u.bubble[i] = 0;
  const k = u.kingdom[i];
  const home = u.target[i];
  const kd = k >= 0 ? w.kingdoms[k] : null;
  // a boat whose dock is gone (or that was just loaded from a save) goes down; the port builds a new one
  if (!kd || !kd.alive || home < 0 || (w.bld[home] !== B.FISHDOCK && w.bld[home] !== B.HARBOR)) {
    killUnit(w, i, 'sank');
    return;
  }
  const st = u.state[i];
  if (st === 1) {
    if (sail(w, i, [2.2, 1.9, 1.7][kind - KIND.FISHBOAT])) arrive(w, i, kd);
    return;
  }
  if (st === 2) {
    u.timer[i] -= 0.1;
    if (u.timer[i] <= 0 && !goHome(w, i)) {
      u.state[i] = 0;
      u.job[i] = IDLE_PHASE;
      u.timer[i] = 5;
    }
    return;
  }
  if (u.timer[i] > 0) {
    u.timer[i] -= 0.1;
    return;
  }
  if (kind === KIND.FISHBOAT) {
    if (!startFishing(w, i)) u.timer[i] = 3;
  } else if (kind === KIND.TRADESHIP) {
    if (!startTrade(w, i)) u.timer[i] = 20;
  } else {
    if (u.age[i] > 0) {
      u.age[i] -= 1;
      return;
    }
    if (kd.pop >= 40 && u.look[i] === 0) {
      if (!startVoyage(w, i, kd)) u.timer[i] = 30;
    } else if (u.look[i] > 0) {
      u.timer[i] = 5;
    } else {
      u.timer[i] = 10;
    }
  }
}
