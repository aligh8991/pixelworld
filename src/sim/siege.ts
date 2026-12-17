import { FX } from '../shared/fx';
import { BX } from '../shared/buildings';
import { pushEvent } from './world';
import type { World, Kingdom } from './world';
import { isWalkable } from './pathfind';
import { wreck } from './rebuild';
import { pushFx } from './fx';
import { builtCounts } from './industry';
import { enemiesOf, armySize, armyGathered, isSoldier, warStats } from './war';

// Siege engines: a battering ram and a catapult. They are not people but machines that move by themselves.
// - Who builds them: a kingdom at war, with a barracks, an army that has gathered and the timber for it (a ram: 30 wood and 4 soldiers; a catapult: 40 wood, 10 stone and 6 soldiers).
//   A kingdom has at most one of each, and builds it at its barracks.
// - What they do: they roll toward the enemy village. The ram goes for walls and gates and hits what is next to it every three seconds; a building needs several blows
//   (a wall three, a gate four, anything else two). The catapult stops eight tiles away, goes for towers first, and throws a stone every five seconds that lands after a moment (a tower needs three, anything else two).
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
      list.push({ id: st.nextId++, kind, kingdom: kd.id, x: at[0], y: at[1], hp: s.hp, target: -1, retarget: 0, next: 0, hitIdx: -1, hitAt: 0, strikeUntil: 0, stuck: 0, face: 0, working: false, skip: new Set<number>() });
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

// Called every tick: builds, moves and works the engines.
export function updateSiege(w: World): void {
  const st = storeOf(w);
  const list = st.list;
  if (w.tick % 100 === 60) build(w);
  if (list.length === 0) return;
  if (st.hits.size > 300) st.hits.clear();
  const n = w.size;
  const u = w.units;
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
    if (e.target < 0 || w.bld[e.target] === 0 || w.tick >= e.retarget) {
      e.target = pickTarget(w, e, foes);
      e.retarget = w.tick + 200;
      e.stuck = 0;
    }
    if (e.target < 0) {
      e.working = false;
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
    const sx = (dx / dist) * S.speed;
    const sy = (dy / dist) * S.speed;
    if (walk(w, e.x + sx, e.y + sy)) {
      e.x += sx;
      e.y += sy;
      e.stuck = 0;
    } else if (walk(w, e.x + sx, e.y)) e.x += sx;
    else if (walk(w, e.x, e.y + sy)) e.y += sy;
    else {
      e.stuck++;
      // an engine that cannot get through looks for another target, and is given up after a while
      if (e.stuck > 40) {
        e.skip.add(e.target);
        e.target = -1;
      }
      if (e.stuck > 300) list.splice(i, 1);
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
