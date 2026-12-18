import { FX } from '../shared/fx';
import { BX } from '../shared/buildings';
import { pushEvent } from './world';
import type { World, Kingdom } from './world';
import { isWalkable, findPath } from './pathfind';
import { wreck } from './rebuild';
import { pushFx } from './fx';
import { builtCounts } from './industry';
import { enemiesOf, armySize, armyGathered, isSoldier, warStats } from './war';

// Siege engines: a battering ram and a catapult. They are not people but machines that move by themselves.
// - Who builds them: a kingdom at war, with a barracks, an army that has gathered and the timber for it (a ram: 30 wood and 4 soldiers; a catapult: 40 wood, 10 stone and 6 soldiers).
//   A kingdom has at most one of each, and builds it at its barracks.
// - What they do: they roll toward the enemy village. The ram goes for walls and gates and hits what is next to it every three seconds; a building needs several blows
//   (a wall three, a gate four, anything else two). The catapult stops eight tiles away, goes for towers first, and throws a stone every five seconds that lands after a moment (a tower needs three, anything else two).
// - How they find the way: an engine searches for a path (the same search the people use) to a spot from which it can work on its target: a tile next to the target for a ram,
//   a tile between five and a bit under eight tiles away for a catapult. It goes round walls, houses and water, and through open gates. A path it cannot find means the target is given up and another is chosen;
//   an engine that finds no way to anything for a while is given up. A new path is searched when the target changes or when something blocks the way. Only one search is made in a tick.
// - What stops them: enemy soldiers next to an engine hurt it (a ram has 80 health, a catapult 50). They are gone when the war ends. Engines are not saved with the world.
export const ENGINE = { RAM: 0, CATAPULT: 1 };
// the numbers of one engine in a frame: id, x, y, kind, kingdom, flags, health (0 to 1), and the x and y of what it is aiming at
export const ENGINE_STRIDE = 9;

interface Engine {
  id: number;
  kind: number;
  kingdom: number;
  x: number;
  y: number;
  hp: number;
  target: number;
  retarget: number;
  next: number;
  hitIdx: number;
  hitAt: number;
  strikeUntil: number;
  stuck: number;
  face: number;
  working: boolean;
  skip: Set<number>;
  // the tiles of the way to the target (not the one it stands on), and how far along it is; null when a way has to be found
  path: Int32Array | null;
  pathI: number;
  // no new target is chosen before this tick
  idleUntil: number;
}

interface Store {
  list: Engine[];
  nextId: number;
  hits: Map<number, number>;
}

// health, tiles per tick, how close it must be to work, ticks between blows, what it costs and how big an army its kingdom needs
const STATS = [
  { name: 'battering ram', hp: 80, speed: 0.045, reach: 1.9, every: 30, wood: 30, stone: 0, army: 4 },
  { name: 'catapult', hp: 50, speed: 0.035, reach: 8, every: 50, wood: 40, stone: 10, army: 6 },
];

// a stone thrown by a catapult lands this many ticks after it is thrown
const FLIGHT = 6;
// how many tiles one search for a way may look at, and how many spots to try as the goal
const PATH_NODES = 6000;
const GOAL_TRIES = 4;

const stores = new WeakMap<World, Store>();

function storeOf(w: World): Store {
  let s = stores.get(w);
  if (!s) {
    s = { list: [], nextId: 1, hits: new Map<number, number>() };
    stores.set(w, s);
  }
  return s;
}

function walk(w: World, x: number, y: number): boolean {
  const n = w.size;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= n || ty >= n) return false;
  return isWalkable(w, ty * n + tx, false);
}

// a free spot beside the barracks of a kingdom
function spawnSpot(w: World, kd: Kingdom): number[] | null {
  const n = w.size;
  for (const p of kd.plan) {
    if (p.t !== BX.BARRACKS || p.st !== 2 || w.bld[p.y * n + p.x] !== p.t) continue;
    for (const o of [[1.5, 3.5], [1.5, -1.5], [-1.5, 1.5], [3.5, 1.5], [1.5, 4.5]]) {
      if (walk(w, p.x + o[0], p.y + o[1])) return [p.x + o[0], p.y + o[1]];
    }
  }
  return null;
}

// every ten seconds a kingdom at war may build the engines it lacks
function build(w: World): void {
  const list = storeOf(w).list;
  for (const kd of w.kingdoms) {
    if (!kd.alive || enemiesOf(kd.id).length === 0 || !armyGathered(kd.id)) continue;
    if (builtCounts(w, kd)[BX.BARRACKS] === 0) continue;
    const army = armySize(w, kd.id);
    for (let kind = 0; kind < STATS.length; kind++) {
      const s = STATS[kind];
      if (army < s.army || kd.wood < s.wood || kd.stone < s.stone) continue;
      if (list.some((e) => e.kingdom === kd.id && e.kind === kind)) continue;
      const at = spawnSpot(w, kd);
      if (!at) continue;
      kd.wood -= s.wood;
      kd.stone -= s.stone;
      const st = storeOf(w);
      list.push({ id: st.nextId++, kind, kingdom: kd.id, x: at[0], y: at[1], hp: s.hp, target: -1, retarget: 0, next: 0, hitIdx: -1, hitAt: 0, strikeUntil: 0, stuck: 0, face: 0, working: false, skip: new Set<number>(), path: null, pathI: 0, idleUntil: 0 });
      pushEvent(w, 'war', kd.name + ' built a ' + s.name, Math.floor(at[0]), Math.floor(at[1]), kd.id);
      break;
    }
  }
}

// the building an engine goes for: a ram the walls and gates (then anything), a catapult the towers (then anything but walls)
function pickTarget(w: World, e: Engine, foes: number[]): number {
  const n = w.size;
  let foe = -1;
  let fd = 1e9;
  for (const f of foes) {
    const k = w.kingdoms[f];
    if (!k || !k.alive) continue;
    const d = Math.hypot(k.cx - e.x, k.cy - e.y);
    if (d < fd) {
      fd = d;
      foe = f;
    }
  }
  if (foe < 0) return -1;
  const k = w.kingdoms[foe];
  let best = -1;
  let bs = 1e9;
  for (let y = Math.max(0, k.cy - 30); y <= Math.min(n - 1, k.cy + 30); y++) {
    for (let x = Math.max(0, k.cx - 30); x <= Math.min(n - 1, k.cx + 30); x++) {
      const idx = y * n + x;
      const b = w.bld[idx];
      if (b === 0 || w.owner[idx] !== foe || e.skip.has(idx)) continue;
      // 4, 5 and 6 are the palisade, the stone wall and the gate (see BUILDING_KEYS)
      const wall = b === 4 || b === 5 || b === 6;
      const tower = b === BX.WATCHTOWER || b === BX.ARCHERTOWER;
      let d = Math.hypot(x + 0.5 - e.x, y + 0.5 - e.y);
      if (e.kind === ENGINE.RAM) d += wall ? 0 : 12;
      else d += tower ? 0 : wall ? 8 : 4;
      if (d < bs) {
        bs = d;
        best = idx;
      }
    }
  }
  return best;
}

// how many blows a building takes before it falls
function blowsNeeded(w: World, idx: number): number {
  const b = w.bld[idx];
  if (b === 6 || b === BX.WATCHTOWER || b === BX.ARCHERTOWER) return b === 6 ? 4 : 3;
  if (b === 5 || b === 4) return 3;
  return 2;
}

// one blow on a building: 0 it still stands, 1 it is down, 2 it cannot be knocked down (the center of a village)
function blow(w: World, st: Store, idx: number): number {
  const n = w.size;
  const x = idx % n;
  const y = Math.floor(idx / n);
  if (w.bld[idx] === 0) return 1;
  const c = (st.hits.get(idx) || 0) + 1;
  if (c < blowsNeeded(w, idx)) {
    st.hits.set(idx, c);
    pushFx(w, FX.STRIKE, x + 0.5, y + 0.5, 0, 0);
    return 0;
  }
  st.hits.delete(idx);
  if (wreck(w, x, y) > 0) {
    warStats.wrecked++;
    pushFx(w, FX.COLLAPSE, x + 0.5, y + 0.5, 0, 0);
    return 1;
  }
  return 2;
}

// Looks for a way to a spot from which the engine can work on its target. The spots are the walkable tiles at the right distance from the target (a tile next to it for a ram,
// five to about eight tiles away for a catapult). A few of them are tried, spread over the list sorted by distance from the engine, so that one spot inside a closed pocket does not decide everything.
// Returns the tiles to walk through, or null when none of the spots can be reached.
function planPath(w: World, e: Engine): Int32Array | null {
  const n = w.size;
  const S = STATS[e.kind];
  const tx = e.target % n;
  const ty = Math.floor(e.target / n);
  const lo = e.kind === ENGINE.RAM ? 0 : 4.5;
  const hi = e.kind === ENGINE.RAM ? 1.6 : S.reach - 0.4;
  const r = Math.ceil(hi);
  const spots: number[][] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dy);
      if (d < lo || d > hi) continue;
      const x = tx + dx;
      const y = ty + dy;
      if (!walk(w, x + 0.5, y + 0.5)) continue;
      spots.push([x, y, Math.hypot(x + 0.5 - e.x, y + 0.5 - e.y)]);
    }
  }
  if (spots.length === 0) return null;
  spots.sort((a, b) => a[2] - b[2]);
  const sx = Math.floor(e.x);
  const sy = Math.floor(e.y);
  const tries = Math.min(GOAL_TRIES, spots.length);
  for (let k = 0; k < tries; k++) {
    const s = spots[Math.floor((k * spots.length) / tries)];
    const p = findPath(w, sx, sy, s[0], s[1], false, PATH_NODES);
    if (p) return p;
  }
  return null;
}

// Called every tick: builds, moves and works the engines.
export function updateSiege(w: World): void {
  const st = storeOf(w);
  const list = st.list;
  if (w.tick % 100 === 60) build(w);
  if (list.length === 0) return;
  if (st.hits.size > 300) st.hits.clear();
  const n = w.size;
  const u = w.units;
  // only one search for a way a tick, so a war with many engines does not slow the game
  let searches = 1;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    const S = STATS[e.kind];
    const kd = w.kingdoms[e.kingdom];
    const foes = kd && kd.alive ? enemiesOf(e.kingdom) : [];
    if (foes.length === 0) {
      list.splice(i, 1);
      continue;
    }
    // enemy soldiers next to an engine hurt it
    if (w.tick % 5 === 0) {
      let near = 0;
      for (let j = 0; j < u.count; j++) {
        if (u.alive[j] !== 1 || !isSoldier(j) || foes.indexOf(u.kingdom[j]) < 0) continue;
        if (Math.hypot(u.x[j] - e.x, u.y[j] - e.y) < 1.8) near++;
      }
      e.hp -= near * 2;
    }
    if (e.hp <= 0) {
      pushFx(w, FX.COLLAPSE, e.x, e.y, 0, 0);
      pushEvent(w, 'war', 'A ' + S.name + ' of ' + kd.name + ' was destroyed', Math.floor(e.x), Math.floor(e.y), e.kingdom);
      list.splice(i, 1);
      continue;
    }
    // a stone thrown by a catapult lands
    if (e.hitIdx >= 0 && w.tick >= e.hitAt) {
      const r = blow(w, st, e.hitIdx);
      if (r === 2) e.skip.add(e.hitIdx);
      if (r !== 0 && e.target === e.hitIdx) e.target = -1;
      e.hitIdx = -1;
    }
    if (w.tick < e.idleUntil) {
      e.working = false;
      continue;
    }
    if (e.target < 0 || w.bld[e.target] === 0 || w.tick >= e.retarget) {
      const old = e.target;
      e.target = pickTarget(w, e, foes);
      e.retarget = w.tick + 200;
      // the way is kept when the target stays the same
      if (e.target !== old) e.path = null;
    }
    if (e.target < 0) {
      e.working = false;
      e.path = null;
      continue;
    }
    const tx = (e.target % n) + 0.5;
    const ty = Math.floor(e.target / n) + 0.5;
    const dx = tx - e.x;
    const dy = ty - e.y;
    const dist = Math.hypot(dx, dy);
    e.face = dx < 0 ? 1 : 0;
    if (dist <= S.reach) {
      e.working = true;
      e.stuck = 0;
      if (w.tick < e.next || e.hitIdx >= 0) continue;
      e.next = w.tick + S.every;
      e.strikeUntil = w.tick + (e.kind === ENGINE.RAM ? 3 : 4);
      if (e.kind === ENGINE.RAM) {
        const r = blow(w, st, e.target);
        if (r === 2) e.skip.add(e.target);
        if (r !== 0) e.target = -1;
      } else {
        e.hitIdx = e.target;
        e.hitAt = w.tick + FLIGHT;
      }
      continue;
    }
    e.working = false;
    // find the way when there is none yet
    if (!e.path) {
      if (searches <= 0) continue;
      searches--;
      const p = planPath(w, e);
      if (!p) {
        // no way to this target: give it up, pick another soon; an engine that finds no way to anything for a while is given up
        e.skip.add(e.target);
        e.target = -1;
        e.idleUntil = w.tick + 10;
        e.stuck += 25;
        if (e.stuck > 300) list.splice(i, 1);
        continue;
      }
      e.path = p;
      e.pathI = 0;
      e.stuck = 0;
    }
    // follow the way, tile by tile
    if (e.pathI >= e.path.length) {
      // the end of the way and still not in reach: look again
      e.path = null;
      e.stuck += 5;
      if (e.stuck > 300) list.splice(i, 1);
      continue;
    }
    const wp = e.path[e.pathI];
    const wx = (wp % n) + 0.5;
    const wy = Math.floor(wp / n) + 0.5;
    if (!walk(w, wx, wy)) {
      // something was built on the way: look for another
      e.path = null;
      e.stuck += 5;
      if (e.stuck > 300) list.splice(i, 1);
      continue;
    }
    const mx = wx - e.x;
    const my = wy - e.y;
    const md = Math.hypot(mx, my);
    if (md <= S.speed * 1.2) {
      e.x = wx;
      e.y = wy;
      e.pathI++;
    } else {
      e.x += (mx / md) * S.speed;
      e.y += (my / md) * S.speed;
      e.face = mx < 0 ? 1 : 0;
    }
  }
}

// the engines of a frame, ENGINE_STRIDE numbers each; flags: bit 0 faces left, bit 1 is at work, bit 2 has just struck or thrown
export function engineFrame(w: World): Float32Array {
  const list = storeOf(w).list;
  const n = w.size;
  const a = new Float32Array(list.length * ENGINE_STRIDE);
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const o = i * ENGINE_STRIDE;
    const aim = e.hitIdx >= 0 ? e.hitIdx : e.target;
    a[o] = e.id;
    a[o + 1] = e.x;
    a[o + 2] = e.y;
    a[o + 3] = e.kind;
    a[o + 4] = e.kingdom;
    a[o + 5] = e.face | (e.working ? 2 : 0) | (w.tick < e.strikeUntil ? 4 : 0);
    a[o + 6] = Math.max(0, e.hp) / STATS[e.kind].hp;
    a[o + 7] = aim >= 0 ? (aim % n) + 0.5 : e.x;
    a[o + 8] = aim >= 0 ? Math.floor(aim / n) + 0.5 : e.y;
  }
  return a;
}
