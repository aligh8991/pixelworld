import { T, R, B } from '../shared/constants';
import { layRoad, ROAD } from './roads';
import { streetReach, armToward, ARM_DX, ARM_DY } from './layout';
import { gatesOf } from './castle';
import { kingdomOf } from './kingdoms';
import type { World, Village } from './world';

// The road between a village and the village that sent its settlers. It is a least-cost road, the way the procedural road makers do it (Galin and others, Emilien and others):
// the cheapest way over the ground, where a tile costs more for forest, hills, snow, swamp, trees and rocks and for land of another kingdom, a tile that already has a road costs very little
// (so a new road joins the roads that are there and does not run beside them), and a building or a wall cannot be crossed. The road is laid on tiles that join side by side, never only at a corner,
// because a road that touches at corners only looks broken.
// A road over flat, empty ground would run dead straight, which is not what roads do. A real road follows the lie of the land, the dry ground and the fords; the game has no heights, so a soft
// field of noise stands in for the lie of the land (a rough patch costs up to one more per tile than a smooth one), and the road winds round the rough patches. A turn costs a little,
// so the road still goes in long runs and not in a staircase. The noise comes from the seed of the world, so the same world always gets the same roads.
// It runs from gate to gate: it leaves a village by the gate that is nearest to the other village (the avenue of that gate carries it to the center), and a village that has no wall yet
// by the end of its avenue that faces the other village. When a wall is planned afterwards (or its gates change) the way is worked out again, so a wall never cuts the road: the road goes through the gate.
// A gate does not always stand on the avenue (it stands on the nearest straight stretch of the wall), so a walled village also gets a short road from the gate in to the avenue, a few tiles from the center,
// and the street that is there already is joined, not copied.
// If something is built on the way before the road is finished (a house, a field, a wall), the way is worked out again at once, and does not wait ten minutes with a hole in the road.
// It is laid from the parent to the daughter, a few tiles a second, at the cost of wood, by the daughter if it can spare it and by the parent if not.
const ROAD_WOOD = 0.5;
const WOOD_RESERVE = 30;
const TILES_PER_CALL = 2;
// the way is worked out again after ten minutes if there was one (it follows the roads laid since), and after a minute if there was none
const REROUTE_TICKS = 6000;
const RETRY_TICKS = 600;
const MAX_NODES = 120000;
// the cost of a tile that already has a road, of a turn, and of land that belongs to another kingdom
const ON_ROAD = 0.35;
const TURN = 0.25;
const FOREIGN = 3;
// the size of the patches of rough ground, in tiles, and the most that a rough patch adds to the cost of a tile
const PATCH = 8;
const ROUGH = 1.3;
// the key of the road that joins a gate to its avenue, apart from the keys of the roads between villages (those are the numbers of the villages)
const JOIN_KEY = 1000000;

interface Route {
  path: Int32Array | null;
  at: number;
  from: number;
  to: number;
}

const routes = new WeakMap<World, Map<number, Route>>();

function routesOf(w: World): Map<number, Route> {
  let m = routes.get(w);
  if (!m) {
    m = new Map<number, Route>();
    routes.set(w, m);
  }
  return m;
}

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

// a number from 0 to 1 for every corner of a grid of patches, always the same for the same world
function corner(x: number, y: number, seed: number): number {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul((seed | 0) + 5, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// soft noise from 0 to 1: the four corners of the patch that holds the tile, blended smoothly
export function roughness(x: number, y: number, seed: number): number {
  const gx = x / PATCH;
  const gy = y / PATCH;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = corner(x0, y0, seed) * (1 - sx) + corner(x0 + 1, y0, seed) * sx;
  const bottom = corner(x0, y0 + 1, seed) * (1 - sx) + corner(x0 + 1, y0 + 1, seed) * sx;
  return top * (1 - sy) + bottom * sy;
}

// what it costs to lay a road over a tile, or -1 when it cannot be done: water, lava, a mountain and every building except a gate are in the way
function tileCost(w: World, idx: number, home: number): number {
  const t = w.type[idx];
  if (t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN) return -1;
  const b = w.bld[idx];
  if (b !== B.NONE && b !== B.GATE) return -1;
  if (w.road[idx] !== ROAD.NONE) return ON_ROAD;
  const x = idx % w.size;
  let c = 1 + ROUGH * roughness(x, (idx - x) / w.size, w.seed);
  if (t === T.SWAMP) c += 1.5;
  else if (t === T.FOREST || t === T.SNOW || t === T.HILLS) c += 0.5;
  if (w.res[idx] === R.TREE || w.res[idx] === R.ROCK) c += 0.5;
  const o = w.owner[idx];
  if (o >= 0 && kingdomOf(w, o) !== home) c += FOREIGN;
  return c;
}

// the search keeps one state for every tile and the way it was entered (four), so a turn can be charged
let gBuf = new Float32Array(0);
let fromBuf = new Int32Array(0);
let seenBuf = new Uint32Array(0);
let closedBuf = new Uint32Array(0);
let stamp = 0;
const heapS: number[] = [];
const heapF: number[] = [];

function heapPush(s: number, f: number): void {
  let i = heapS.length;
  heapS.push(s);
  heapF.push(f);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapF[p] <= f) break;
    heapS[i] = heapS[p];
    heapF[i] = heapF[p];
    i = p;
  }
  heapS[i] = s;
  heapF[i] = f;
}

function heapPop(): number {
  const top = heapS[0];
  const s = heapS.pop() as number;
  const f = heapF.pop() as number;
  const n = heapS.length;
  if (n > 0) {
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= n) break;
      if (c + 1 < n && heapF[c + 1] < heapF[c]) c++;
      if (heapF[c] >= f) break;
      heapS[i] = heapS[c];
      heapF[i] = heapF[c];
      i = c;
    }
    heapS[i] = s;
    heapF[i] = f;
  }
  return top;
}

// the cheapest road from the tile start to the tile goal on tiles that join side by side (the tiles in order, start first), or null if there is none within reach
export function roadPath(w: World, start: number, goal: number, home: number): Int32Array | null {
  const n = w.size;
  const total = n * n * 4;
  if (gBuf.length < total) {
    gBuf = new Float32Array(total);
    fromBuf = new Int32Array(total);
    seenBuf = new Uint32Array(total);
    closedBuf = new Uint32Array(total);
    stamp = 0;
  }
  if (start < 0 || goal < 0 || start >= n * n || goal >= n * n || tileCost(w, goal, home) < 0) return null;
  stamp++;
  heapS.length = 0;
  heapF.length = 0;
  const gx = goal % n;
  const gy = (goal - gx) / n;
  const sx = start % n;
  const sy = (start - sx) / n;
  const h0 = (Math.abs(sx - gx) + Math.abs(sy - gy)) * 0.8;
  for (let d = 0; d < 4; d++) {
    const s = start * 4 + d;
    seenBuf[s] = stamp;
    gBuf[s] = 0;
    fromBuf[s] = -1;
    heapPush(s, h0);
  }
  let nodes = 0;
  while (heapS.length > 0) {
    const s = heapPop();
    if (closedBuf[s] === stamp) continue;
    closedBuf[s] = stamp;
    const idx = s >> 2;
    const d = s & 3;
    if (idx === goal) {
      const tiles: number[] = [];
      for (let c = s; c !== -1; c = fromBuf[c]) tiles.push(c >> 2);
      tiles.reverse();
      return Int32Array.from(tiles);
    }
    if (++nodes > MAX_NODES) return null;
    const cx = idx % n;
    const cy = (idx - cx) / n;
    for (let nd = 0; nd < 4; nd++) {
      const nx = cx + DX[nd];
      const ny = cy + DY[nd];
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const ni = ny * n + nx;
      const c = tileCost(w, ni, home);
      if (c < 0) continue;
      const ns = ni * 4 + nd;
      if (closedBuf[ns] === stamp) continue;
      const ng = gBuf[s] + c + (nd !== d ? TURN : 0);
      if (seenBuf[ns] !== stamp || ng < gBuf[ns]) {
        seenBuf[ns] = stamp;
        gBuf[ns] = ng;
        fromBuf[ns] = s;
        heapPush(ns, ng + (Math.abs(nx - gx) + Math.abs(ny - gy)) * 0.8);
      }
    }
  }
  return null;
}

// Where the road of village v leaves it, on the way to the village other: the gate of its wall that is nearest to the other village; with no wall (yet),
// the end of the avenue that faces the other village. -1 when there is no tile to start from.
export function linkEnd(w: World, v: Village, other: Village): number {
  const n = w.size;
  const gates = gatesOf(v);
  if (gates.length > 0) {
    let best = gates[0];
    let bd = 1e9;
    for (const g of gates) {
      const gx = g % n;
      const gy = (g - gx) / n;
      const d = (gx - other.cx) * (gx - other.cx) + (gy - other.cy) * (gy - other.cy);
      if (d < bd) {
        bd = d;
        best = g;
      }
    }
    return best;
  }
  const arm = armToward(v, other.cx, other.cy);
  const home = kingdomOf(w, v.id);
  for (let r = streetReach(v); r >= 2; r--) {
    const x = v.cx + ARM_DX[arm] * r;
    const y = v.cy + ARM_DY[arm] * r;
    if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1) continue;
    const idx = y * n + x;
    if (tileCost(w, idx, home) >= 0) return idx;
  }
  return -1;
}

// a tile of the avenue of village v that faces the village other, three to five steps from its center (inside any wall), or -1
function innerTile(w: World, v: Village, other: Village): number {
  const n = w.size;
  const arm = armToward(v, other.cx, other.cy);
  const home = kingdomOf(w, v.id);
  for (let r = 3; r <= 5; r++) {
    const x = v.cx + ARM_DX[arm] * r;
    const y = v.cy + ARM_DY[arm] * r;
    if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1) continue;
    const idx = y * n + x;
    if (tileCost(w, idx, home) >= 0) return idx;
  }
  return -1;
}

// Lays a little more of the road along the route kept under key, from one tile to another, and works the route out again when it is old, when its ends have moved,
// or when something has been built on it. The wood is paid by the daughter village if it can spare it, and by the parent if not.
function follow(w: World, m: Map<number, Route>, key: number, from: number, to: number, home: number, daughter: Village, parent: Village): void {
  let r = m.get(key);
  if (!r || r.from !== from || r.to !== to || w.tick - r.at > (r.path ? REROUTE_TICKS : RETRY_TICKS)) {
    r = { path: from >= 0 && to >= 0 ? roadPath(w, from, to, home) : null, at: w.tick, from, to };
    m.set(key, r);
  }
  if (!r.path) return;
  let laid = 0;
  for (let i = 0; i < r.path.length && laid < TILES_PER_CALL; i++) {
    const idx = r.path[i];
    if (w.road[idx] !== ROAD.NONE) continue;
    if (tileCost(w, idx, home) < 0) {
      // something has been built on the way: it is worked out again the next time
      r.at = -1000000000;
      break;
    }
    const payer = daughter.wood >= WOOD_RESERVE ? daughter : parent.wood >= WOOD_RESERVE ? parent : null;
    if (!payer) break;
    if (layRoad(w, idx, ROAD.DIRT)) {
      payer.wood -= ROAD_WOOD;
      laid++;
    }
  }
}

// once a second: every village that was founded by another village of its kingdom, and has a house, gets a little more of its road to its parent
export function layLinkRoads(w: World): void {
  const m = routesOf(w);
  for (const v of w.kingdoms) {
    if (!v.alive || v.parent === undefined || v.houses < 1) continue;
    const parent = w.kingdoms[v.parent];
    if (!parent || !parent.alive || kingdomOf(w, parent.id) !== kingdomOf(w, v.id)) continue;
    const home = kingdomOf(w, v.id);
    follow(w, m, v.id, linkEnd(w, parent, v), linkEnd(w, v, parent), home, v, parent);
    // a walled village (the daughter and the parent): the road is carried from its gate in to the avenue, so it does not stop at a gate that is off the avenue
    const ends: Village[][] = [[v, parent], [parent, v]];
    for (let side = 0; side < 2; side++) {
      const here = ends[side][0];
      const there = ends[side][1];
      if (gatesOf(here).length === 0) continue;
      const gate = linkEnd(w, here, there);
      const inner = innerTile(w, here, there);
      if (gate >= 0 && inner >= 0 && gate !== inner) follow(w, m, JOIN_KEY + v.id * 2 + side, gate, inner, home, v, parent);
    }
  }
}
