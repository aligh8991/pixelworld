import { T, R, B } from '../shared/constants';
import { layRoad, ROAD } from './roads';
import { streetReach } from './layout';
import { gatesOf } from './castle';
import { kingdomOf } from './kingdoms';
import type { World, Village } from './world';

// The road between a village and the village that sent its settlers. It is a least-cost road, the way the procedural road makers do it (Galin and others, Emilien and others):
// the cheapest way over the ground, where a tile costs more for forest, hills, snow, swamp, trees and rocks and for land of another kingdom, a tile that already has a road costs very little
// (so a new road joins the roads that are there and does not run beside them), and a building or a wall cannot be crossed. The road is laid on tiles that join side by side, never only at a corner,
// because a road that touches at corners only looks broken; and every turn costs a little, so it runs in long straight stretches and not in a staircase.
// It runs from gate to gate: it leaves a village by the gate that is nearest to the other village (the avenue of that gate carries it to the center), and a village that has no wall yet
// by the end of its avenue that faces the other village. When a wall is planned afterwards (or its gates change) the way is worked out again, so a wall never cuts the road: the road goes through the gate.
// It is laid from the parent to the daughter, a few tiles a second, at the cost of wood, by the daughter if it can spare it and by the parent if not.
const ROAD_WOOD = 0.5;
const WOOD_RESERVE = 30;
const TILES_PER_CALL = 2;
// the way is worked out again after ten minutes if there was one (it follows the roads laid since), and after a minute if there was none
const REROUTE_TICKS = 6000;
const RETRY_TICKS = 600;
const MAX_NODES = 60000;
// the cost of a tile that already has a road, of a turn, and of land that belongs to another kingdom
const ON_ROAD = 0.35;
const TURN = 0.4;
const FOREIGN = 3;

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

// what it costs to lay a road over a tile, or -1 when it cannot be done: water, lava, a mountain and every building except a gate are in the way
function tileCost(w: World, idx: number, home: number): number {
  const t = w.type[idx];
  if (t <= T.OCEAN || t === T.LAVA || t === T.MOUNTAIN) return -1;
  const b = w.bld[idx];
  if (b !== B.NONE && b !== B.GATE) return -1;
  if (w.road[idx] !== ROAD.NONE) return ON_ROAD;
  let c = 1;
  if (t === T.SWAMP) c = 2.5;
  else if (t === T.FOREST || t === T.SNOW || t === T.HILLS) c = 1.5;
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
  const dx = other.cx - v.cx;
  const dy = other.cy - v.cy;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const sx = dx < 0 ? -1 : 1;
  const sy = dy < 0 ? -1 : 1;
  const home = kingdomOf(w, v.id);
  for (let r = streetReach(v); r >= 2; r--) {
    const x = horizontal ? v.cx + sx * r : v.cx;
    const y = horizontal ? v.cy : v.cy + sy * r;
    if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1) continue;
    const idx = y * n + x;
    if (tileCost(w, idx, home) >= 0) return idx;
  }
  return -1;
}

// once a second: every village that was founded by another village of its kingdom, and has a house, gets a little more of its road to its parent
export function layLinkRoads(w: World): void {
  const m = routesOf(w);
  for (const v of w.kingdoms) {
    if (!v.alive || v.parent === undefined || v.houses < 1) continue;
    const parent = w.kingdoms[v.parent];
    if (!parent || !parent.alive || kingdomOf(w, parent.id) !== kingdomOf(w, v.id)) continue;
    const from = linkEnd(w, parent, v);
    const to = linkEnd(w, v, parent);
    let r = m.get(v.id);
    if (!r || r.from !== from || r.to !== to || w.tick - r.at > (r.path ? REROUTE_TICKS : RETRY_TICKS)) {
      r = { path: from >= 0 && to >= 0 ? roadPath(w, from, to, kingdomOf(w, v.id)) : null, at: w.tick, from, to };
      m.set(v.id, r);
    }
    if (!r.path) continue;
    let laid = 0;
    for (let i = 0; i < r.path.length && laid < TILES_PER_CALL; i++) {
      const idx = r.path[i];
      if (w.road[idx] !== ROAD.NONE) continue;
      const payer = v.wood >= WOOD_RESERVE ? v : parent.wood >= WOOD_RESERVE ? parent : null;
      if (!payer) break;
      if (layRoad(w, idx, ROAD.DIRT)) {
        payer.wood -= ROAD_WOOD;
        laid++;
      }
    }
  }
}
