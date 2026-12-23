import { T, B, SOLID, isFarmable } from '../shared/constants';
import { touch } from './world';
import { armToward } from './layout';
import type { Rng } from './rng';
import type { World, Kingdom, PlanItem } from './world';

export const RAYS = 48;

export function inBounds(w: World, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < w.size && y < w.size;
}

export function wallable(w: World, x: number, y: number): boolean {
  if (!inBounds(w, x, y)) return false;
  const t = w.type[y * w.size + x];
  return t === T.SAND || t === T.GRASS || t === T.FOREST || t === T.HILLS || t === T.SNOW || t === T.SWAMP || t >= T.DESERT;
}

export function line4(x0: number, y0: number, x1: number, y1: number): number[][] {
  const pts: number[][] = [[x0, y0]];
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (x !== x1 || y !== y1) {
    const e2 = 2 * err;
    let mx = false;
    let my = false;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
      mx = true;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
      my = true;
    }
    if (mx && my) pts.push([x - sx, y]);
    pts.push([x, y]);
  }
  return pts;
}

// ---- the shape of a wall ----
// A medieval town wall was not a smooth wobbly circle. It was a ring of straight runs of wall between corner towers, rounded and a little squarish or oval,
// following the lie of the land, with its gates where the main roads met it. So the wall of a village is a polygon of sixteen corners: a rounded square
// stretched a little one way, with every corner pushed in or out a little. The corners on each side of the four avenues share a coordinate, so the wall runs
// straight across each avenue and a gate can stand there. The polygon is turned into a radius for each of the 48 rays (what the rest of the game uses),
// and the ground (water, mountains) pulls the wall in where it cannot stand.
const CORNERS = 16;
const SQUARENESS = 2.6;

// how far a rounded square reaches in direction a, as a share of its reach along an axis
function squareReach(a: number): number {
  return 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), SQUARENESS) + Math.pow(Math.abs(Math.sin(a)), SQUARENESS), 1 / SQUARENESS);
}

// the corners of the wall around (0, 0), as x and y in tiles; base is how far it reaches along an axis
export function wallCorners(base: number, rng: Rng): number[][] {
  const stretch = 1 + 0.15 * (rng.next() * 2 - 1);
  const pts: number[][] = [];
  for (let k = 0; k < CORNERS; k++) {
    const a = ((k + 0.5) / CORNERS) * Math.PI * 2;
    const r = base * squareReach(a) * (1 + 0.12 * (rng.next() * 2 - 1));
    pts.push([Math.cos(a) * r * stretch, (Math.sin(a) * r) / stretch]);
  }
  // the two corners next to an axis (east, south, west, north) stand at the same x (east, west) or the same y (south, north)
  const pairs = [[CORNERS - 1, 0, 0], [3, 4, 1], [7, 8, 0], [11, 12, 1]];
  for (const pr of pairs) {
    const m = (pts[pr[0]][pr[2]] + pts[pr[1]][pr[2]]) / 2;
    pts[pr[0]][pr[2]] = m;
    pts[pr[1]][pr[2]] = m;
  }
  return pts;
}

// how far a ray from the middle at angle a goes before it leaves the polygon, or 0 if it never does
export function rayHit(pts: number[][], a: number): number {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let best = 0;
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k];
    const q = pts[(k + 1) % pts.length];
    const ex = q[0] - p[0];
    const ey = q[1] - p[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = (p[0] * ey - p[1] * ex) / den;
    const s = (p[0] * dy - p[1] * dx) / den;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, t);
  }
  return best;
}

export function computeRingRadii(w: World, cx: number, cy: number, baseR: number, rng: Rng): number[] {
  const radii: number[] = [];
  const pts = wallCorners(baseR, rng);
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    const target = Math.max(baseR * 0.8, Math.min(baseR * 1.25, rayHit(pts, a) || baseR));
    let d = 2;
    while (d < target) {
      const x = Math.round(cx + Math.cos(a) * (d + 1));
      const y = Math.round(cy + Math.sin(a) * (d + 1));
      if (!wallable(w, x, y)) break;
      d++;
    }
    // the ground can only pull the wall in; where nothing is in the way it keeps the exact (not whole-tile) reach of the polygon, so its straight runs stay straight
    radii.push(Math.max(3, Math.min(target, d)));
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < RAYS; i++) {
      const prev = radii[(i + RAYS - 1) % RAYS];
      const next = radii[(i + 1) % RAYS];
      radii[i] = Math.min(radii[i], prev + 1.5, next + 1.5);
    }
  }
  return radii;
}

export function ringTiles(w: World, radii: number[], cx: number, cy: number): number[] {
  const pts: number[][] = [];
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    pts.push([Math.round(cx + Math.cos(a) * radii[i]), Math.round(cy + Math.sin(a) * radii[i])]);
  }
  const seen: Record<number, boolean> = {};
  const out: number[] = [];
  for (let i = 0; i < RAYS; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % RAYS];
    const line = line4(a[0], a[1], b[0], b[1]);
    for (const p of line) {
      if (!wallable(w, p[0], p[1])) continue;
      const idx = p[1] * w.size + p[0];
      if (seen[idx]) continue;
      seen[idx] = true;
      out.push(idx);
    }
  }
  return out;
}

// The tiles that people can walk to from the center of a village over open ground (four steps at a time, no further than reach tiles from the center).
// A wall tile that is not among them lies behind water or a mountain and nobody could ever build it, so it is not planned.
function walkableFrom(w: World, cx: number, cy: number, reach: number): Set<number> {
  const n = w.size;
  const seen = new Set<number>();
  const start = cy * n + cx;
  seen.add(start);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    const x = c % n;
    const y = (c - x) / n;
    const near = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const p of near) {
      if (Math.abs(p[0] - cx) > reach || Math.abs(p[1] - cy) > reach || !wallable(w, p[0], p[1])) continue;
      const i = p[1] * n + p[0];
      if (seen.has(i)) continue;
      seen.add(i);
      queue.push(i);
    }
  }
  return seen;
}

// A builder walks to a tile beside the place where he builds. A wall tile with no free tile beside it (the neighbours are other wall tiles, houses, water or mountains) could never be built,
// and the stage of the castle would wait for it for ever. This happens when a wall is planned along a house that is already there, with water on the other side.
function standable(w: World, ring: Set<number>, reach: Set<number>, idx: number): boolean {
  const n = w.size;
  const x = idx % n;
  const y = (idx - x) / n;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (!wallable(w, nx, ny)) continue;
      const ni = ny * n + nx;
      if (ring.has(ni) || SOLID[w.bld[ni]] === 1 || !reach.has(ni)) continue;
      return true;
    }
  }
  return false;
}

export function insideRing(radii: number[], cx: number, cy: number, x: number, y: number, margin: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.hypot(dx, dy);
  let a = Math.atan2(dy, dx);
  if (a < 0) a += Math.PI * 2;
  const f = (a / (Math.PI * 2)) * RAYS;
  const i0 = Math.floor(f) % RAYS;
  const i1 = (i0 + 1) % RAYS;
  const t = f - Math.floor(f);
  const r = radii[i0] * (1 - t) + radii[i1] * t;
  return d < r - margin;
}

// People cannot cut a corner between two wall tiles, so a gate only works on a straight stretch of wall.
// Returns 1 when the way through runs north-south, 2 when it runs east-west, and 0 for a corner or a wall end.
export function gateAxis(w: World, ring: Set<number>, idx: number): number {
  const n = w.size;
  const x = idx % n;
  const y = (idx - x) / n;
  const open = (px: number, py: number): boolean => wallable(w, px, py) && SOLID[w.bld[py * n + px]] === 0;
  const east = ring.has(idx + 1);
  const west = ring.has(idx - 1);
  const north = ring.has(idx - n);
  const south = ring.has(idx + n);
  if (east && west && !north && !south) return open(x, y - 1) && open(x, y + 1) ? 1 : 0;
  if (north && south && !east && !west) return open(x - 1, y) && open(x + 1, y) ? 2 : 0;
  return 0;
}

// A gate with a clear way through: a straight stretch of wall (see gateAxis) where the two tiles on each side of the gate, and the tiles beside them, are open ground that is not wall.
// On an angled stretch of the wall, the steps of the wall come right up to the gate and the way through is a pocket that people get stuck in, so such a spot is not clear.
export function gateClear(w: World, ring: Set<number>, idx: number): boolean {
  const axis = gateAxis(w, ring, idx);
  if (axis === 0) return false;
  const n = w.size;
  const x = idx % n;
  const y = (idx - x) / n;
  for (let s = -2; s <= 2; s++) {
    if (s === 0) continue;
    for (let l = -1; l <= 1; l++) {
      const px = axis === 1 ? x + l : x + s;
      const py = axis === 1 ? y + s : y + l;
      if (!wallable(w, px, py)) return false;
      const pi = py * n + px;
      if (ring.has(pi) || SOLID[w.bld[pi]] !== 0) return false;
    }
  }
  return true;
}

const apronCache = new WeakMap<Kingdom, { ring: number[]; key: string; tiles: Set<number> }>();

// The apron of the gates of a village: three tiles in front of every gate on each side, and the tiles beside them. Nothing is built there (no house and no field),
// so the way to a gate cannot be blocked. It only needs the shape of the ring, not what stands on it, so it does not change as buildings are raised.
export function gateApron(w: World, kd: Kingdom): Set<number> {
  const gates = gatesOf(kd);
  const key = gates.join(',');
  const hit = apronCache.get(kd);
  if (hit && hit.ring === kd.ring && hit.key === key) return hit.tiles;
  const tiles = new Set<number>();
  if (gates.length > 0 && kd.ring.length > 0) {
    const ring = new Set(kd.ring);
    const n = w.size;
    for (const g of gates) {
      const east = ring.has(g + 1);
      const west = ring.has(g - 1);
      const north = ring.has(g - n);
      const south = ring.has(g + n);
      let axis = 0;
      if (east && west && !north && !south) axis = 1;
      else if (north && south && !east && !west) axis = 2;
      if (axis === 0) continue;
      const x = g % n;
      const y = (g - x) / n;
      for (let s = -3; s <= 3; s++) {
        if (s === 0) continue;
        for (let l = -1; l <= 1; l++) {
          const px = axis === 1 ? x + l : x + s;
          const py = axis === 1 ? y + s : y + l;
          if (inBounds(w, px, py)) tiles.add(py * n + px);
        }
      }
    }
  }
  apronCache.set(kd, { ring: kd.ring, key, tiles });
  return tiles;
}

// How many gates a wall has: every wall has two or three. A village has two, and three from 70 people.
// The outer wall of a village gets a gate on every avenue where the inner wall has one (see planOuterWall).
export function gatesFor(kd: Kingdom): number {
  return kd.pop >= 70 ? 3 : 2;
}

// The gates of a kingdom, the main one first. The list is only trusted while it starts with the main gate (kd.gate); if something has set kd.gate on its own
// (a save from before gates were listed, or a test), the list is stale and the kingdom has just that one gate.
export function gatesOf(kd: Kingdom): number[] {
  if (kd.gates && kd.gates.length > 0 && kd.gates[0] === kd.gate) return kd.gates;
  return kd.gate >= 0 ? [kd.gate] : [];
}

// the ray (of the 48 round the center: 0 east, 12 south, 24 west, 36 north) of each arm of the avenues (0 east, 1 west, 2 south, 3 north, see armToward in layout.ts)
const ARM_RAY = [0, RAYS / 2, RAYS / 4, (RAYS * 3) / 4];

// the avenue ray that a wall tile lies nearest to, seen from the village center
function avenueRay(kd: Kingdom, size: number, idx: number): number {
  return ARM_RAY[armToward(kd, idx % size, Math.floor(idx / size))];
}

// the avenue rays that face the villages this one is joined to by a road: the village that founded it and the villages it founded (see linkroads.ts)
function linkRays(w: World, kd: Kingdom): number[] {
  const out: number[] = [];
  for (const v of w.kingdoms) {
    if (!v.alive || v.id === kd.id || (v.parent !== kd.id && kd.parent !== v.id)) continue;
    const r = ARM_RAY[armToward(kd, v.cx, v.cy)];
    if (out.indexOf(r) < 0) out.push(r);
  }
  return out;
}

// the wall tile of the ring that is nearest to where this ray meets the wall, on a straight stretch if there is one; among the tiles on the avenue itself (the row or the column of the center)
// the one with a clear way through is preferred
function gateTileFor(w: World, set: Set<number>, tiles: number[], radii: number[], cx: number, cy: number, ray: number): number {
  const a = (ray / RAYS) * Math.PI * 2;
  const gx = cx + Math.cos(a) * radii[ray];
  const gy = cy + Math.sin(a) * radii[ray];
  let gi = tiles[0];
  let gd = 1e9;
  let ci = -1;
  let cd = 1e9;
  let fallback = tiles[0];
  let fd = 1e9;
  for (const idx of tiles) {
    const x = idx % w.size;
    const y = (idx - x) / w.size;
    const d = (x - gx) * (x - gx) + (y - gy) * (y - gy);
    if (d < fd) {
      fd = d;
      fallback = idx;
    }
    if (d < gd && gateAxis(w, set, idx) > 0) {
      gd = d;
      gi = idx;
    }
    if (d < cd && (x === cx || y === cy) && gateClear(w, set, idx)) {
      cd = d;
      ci = idx;
    }
  }
  if (ci >= 0 && cd <= 64) return ci;
  return gd < 1e9 ? gi : fallback;
}

// how good the ground outside the wall is on an avenue: the number of tiles a wall can stand on in a five by five patch four tiles beyond it
function outsideScore(w: World, radii: number[], cx: number, cy: number, ray: number): number {
  const a = (ray / RAYS) * Math.PI * 2;
  const px = Math.round(cx + Math.cos(a) * (radii[ray] + 4));
  const py = Math.round(cy + Math.sin(a) * (radii[ray] + 4));
  let score = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (wallable(w, px + dx, py + dy)) score++;
  return score;
}

// The gates stand where the avenues (east, south, west, north of the village center) meet the wall, on the sides with the best ground outside, so the main road runs out through them.
// The first one is the main gate, and a gate on the opposite side of a gate already chosen is preferred, as the gates of a town were. If only is given, the gates are chosen
// among those avenues (rays) only; the avenues in prefer (the ones that face the villages that this one is joined to by a road) are chosen before the others.
// If a spot is not a straight stretch of wall, the nearest straight stretch is used.
export function pickGates(w: World, radii: number[], cx: number, cy: number, tiles: number[], rng: Rng, count: number, only?: number[], prefer?: number[]): number[] {
  if (tiles.length === 0) return [];
  const rays = only && only.length > 0 ? only : [0, RAYS / 4, RAYS / 2, (RAYS * 3) / 4];
  const cand: number[][] = [];
  for (const i of rays) cand.push([rng.next() * 2 + outsideScore(w, radii, cx, cy, i) + (prefer && prefer.indexOf(i) >= 0 ? 8 : 0), i]);
  const set = new Set(tiles);
  const want = Math.min(4, Math.max(1, count), cand.length);
  const chosen: number[] = [];
  const out: number[] = [];
  while (out.length < want && cand.length > 0) {
    let bi = 0;
    let bs = -1e9;
    for (let k = 0; k < cand.length; k++) {
      let s = cand[k][0];
      for (const c of chosen) if ((c + RAYS / 2) % RAYS === cand[k][1]) s += 3;
      if (s > bs) {
        bs = s;
        bi = k;
      }
    }
    const pick = cand.splice(bi, 1)[0];
    chosen.push(pick[1]);
    const tile = gateTileFor(w, set, tiles, radii, cx, cy, pick[1]);
    if (out.indexOf(tile) < 0) out.push(tile);
  }
  return out;
}

// the single main gate of a wall, or -1 when the wall has no tiles
export function pickGate(w: World, radii: number[], cx: number, cy: number, tiles: number[], rng: Rng): number {
  const gates = pickGates(w, radii, cx, cy, tiles, rng, 1);
  return gates.length > 0 ? gates[0] : -1;
}

// the nearest straight stretch of wall to a gate that stands on a corner, other than the tiles in skip; -1 if there is none.
// With needClear only a stretch with a clear way through, within six tiles, counts (see gateClear).
function nearestStraight(w: World, kd: Kingdom, set: Set<number>, gate: number, skip: number[], needClear: boolean): number {
  const n = w.size;
  const gx = gate % n;
  const gy = (gate - gx) / n;
  let best = -1;
  let bd = 1e9;
  for (const idx of kd.ring) {
    if (skip.indexOf(idx) >= 0) continue;
    if (needClear ? !gateClear(w, set, idx) : gateAxis(w, set, idx) === 0) continue;
    const x = idx % n;
    const y = (idx - x) / n;
    const d = (x - gx) * (x - gx) + (y - gy) * (y - gy);
    if (d < bd && (!needClear || d <= 36)) {
      bd = d;
      best = idx;
    }
  }
  return best;
}

// makes a wall tile a gate: its plan item becomes a gate item, and if the wall is already up the gate is built in it at once
function setGate(w: World, kd: Kingdom, best: number): void {
  const n = w.size;
  const stone = kd.stage >= 2;
  const bx = best % n;
  const by = (best - bx) / n;
  const built = w.bld[best];
  for (const p of kd.plan) {
    if (p.x === bx && p.y === by && (p.t === B.PALISADE || p.t === B.WALL || p.t === B.GATE)) {
      p.t = B.GATE;
      p.v = built === B.WALL || (built === B.NONE && stone) ? 1 : 0;
      if (built === B.WALL || built === B.PALISADE) p.st = 2;
    }
  }
  if (built === B.WALL || built === B.PALISADE) {
    w.bld[best] = B.GATE;
    w.bvar[best] = built === B.WALL ? 1 : 0;
  }
  touch(w, best);
}

// moves one gate to a new wall tile: the old gate becomes wall again, the new one becomes a gate (built if the wall is already up)
function moveGate(w: World, kd: Kingdom, gate: number, best: number): void {
  const n = w.size;
  const gx = gate % n;
  const gy = (gate - gx) / n;
  const wallType = kd.stage >= 2 ? B.WALL : B.PALISADE;
  for (const p of kd.plan) {
    if (p.x === gx && p.y === gy && p.t === B.GATE) {
      p.t = wallType;
      p.v = 0;
    }
  }
  if (w.bld[gate] === B.GATE) {
    w.bld[gate] = w.bvar[gate] === 1 ? B.WALL : B.PALISADE;
    w.bvar[gate] = 0;
  }
  touch(w, gate);
  setGate(w, kd, best);
}

// A gate on a corner seals the whole village, and so does a gate on an angled stretch where the steps of the wall close in on it. If a kingdom has one, move the gate to the nearest straight stretch of wall
// with a clear way through (or, when there is none, to a straight stretch if the gate is on a corner). This is done for every gate.
export function ensureGate(w: World, kd: Kingdom): void {
  if (kd.ring.length === 0) return;
  const gates = gatesOf(kd);
  if (gates.length === 0) return;
  const set = new Set(kd.ring);
  const fixed: number[] = [];
  for (const g of gates) {
    const straight = gateAxis(w, set, g) > 0;
    if (straight && gateClear(w, set, g)) {
      fixed.push(g);
      continue;
    }
    let best = nearestStraight(w, kd, set, g, gates.concat(fixed), true);
    if (best < 0 && !straight) best = nearestStraight(w, kd, set, g, gates.concat(fixed), false);
    if (best < 0) {
      fixed.push(g);
      continue;
    }
    moveGate(w, kd, g, best);
    fixed.push(best);
  }
  kd.gates = fixed;
  kd.gate = fixed[0];
}

// A house now holds ten people, so the house counts that start the stone castle and the outer wall are lower than they were; the villages that trigger them are the same size as before.
export function stageTrigger(stage: number, stageDone: number, pop: number, houses: number, wood: number, stone: number, attacked: boolean): number {
  if (stage === 0 && pop >= 6 && houses >= 1 && wood >= 12) return 1;
  if (stage === 1 && stageDone === 1) {
    if ((pop >= 14 && houses >= 2 && stone >= 15) || (attacked && stone >= 10)) return 2;
  }
  // a big village that has finished its castle builds a second, wider wall around its suburbs
  if (stage === 2 && stageDone === 2 && pop >= 40 && houses >= 4 && stone >= 40) return 3;
  return 0;
}

// house plan items carry the footprint piece (0-3) in the low bits and the tier above it; 255 means upgrade
export const UPGRADE = 255;

export function canBuildAt(w: World, x: number, y: number, t: number, v: number): boolean {
  if (!inBounds(w, x, y)) return false;
  const idx = y * w.size + x;
  const tt = w.type[idx];
  const b = w.bld[idx];
  if (t === B.HOUSE && v === UPGRADE) return b === B.HOUSE;
  if (t === B.FARM) return isFarmable(tt) && b === B.NONE;
  if (t === B.WALL) return wallable(w, x, y) && (b === B.NONE || b === B.PALISADE);
  if (t === B.GATE) return wallable(w, x, y) && (b === B.NONE || (v === 1 && b === B.GATE));
  if (!wallable(w, x, y)) return false;
  return b === B.NONE && SOLID[b] === 0;
}

// tiles that are reserved by queued (not yet built) plan items, by tile index
export function planMap(w: World, kd: Kingdom): Record<number, number> {
  const m: Record<number, number> = {};
  for (const p of kd.plan) if (p.st < 2 && p.v !== UPGRADE) m[p.y * w.size + p.x] = p.t;
  return m;
}

// A 2x2 house needs free ground under it and an empty one-tile ring around it, so houses never touch each other or fields. It also keeps off the apron of a gate.
export function houseFits(w: World, kd: Kingdom, x: number, y: number, pm: Record<number, number>): boolean {
  const n = w.size;
  const apron = gateApron(w, kd);
  for (let dy = -1; dy <= 2; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (!inBounds(w, xx, yy)) return false;
      const idx = yy * n + xx;
      if (apron.has(idx)) return false;
      const under = dx >= 0 && dx <= 1 && dy >= 0 && dy <= 1;
      if (under) {
        if (!canBuildAt(w, xx, yy, B.HOUSE, 0) || pm[idx] !== undefined) return false;
        const ow = w.owner[idx];
        if (ow >= 0 && ow !== kd.id) return false;
      } else if (w.bld[idx] !== B.NONE || pm[idx] !== undefined) {
        return false;
      }
    }
  }
  return true;
}

// A field may touch other fields but keeps clear of houses, the village center, stockpiles and walls, and off the apron of a gate.
export function farmFits(w: World, kd: Kingdom, x: number, y: number, pm: Record<number, number>): boolean {
  if (!canBuildAt(w, x, y, B.FARM, 0)) return false;
  const n = w.size;
  const here = y * n + x;
  if (pm[here] !== undefined) return false;
  if (gateApron(w, kd).has(here)) return false;
  const ow = w.owner[here];
  if (ow >= 0 && ow !== kd.id) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (!inBounds(w, x + dx, y + dy)) continue;
      const idx = (y + dy) * n + (x + dx);
      const b = w.bld[idx];
      if (b !== B.NONE && b !== B.FARM) return false;
      const pt = pm[idx];
      if (pt !== undefined && pt !== B.FARM) return false;
    }
  }
  return true;
}

function item(t: number, v: number, x: number, y: number, wood: number, stone: number, work: number, stage: number, gen: boolean): PlanItem {
  return { t, v, x, y, w: wood, s: stone, work, st: 0, stage, gen };
}

export function planPalisade(w: World, kd: Kingdom): void {
  let maxD = 0;
  for (const p of kd.plan) maxD = Math.max(maxD, Math.hypot(p.x + 1 - kd.cx, p.y + 1 - kd.cy));
  const baseR = Math.min(14, Math.max(9, Math.ceil(maxD) + 3));
  const radii = computeRingRadii(w, kd.cx, kd.cy, baseR, w.rng);
  const reach = walkableFrom(w, kd.cx, kd.cy, 26);
  // a wall tile that nobody can walk to (behind water or a mountain), or that nobody can stand beside (a house on one side and water on the other), could never be built, so it is left out
  const cand = ringTiles(w, radii, kd.cx, kd.cy).filter((idx) => reach.has(idx));
  const candSet = new Set(cand);
  const tiles = cand.filter((idx) => standable(w, candSet, reach, idx));
  const gates = pickGates(w, radii, kd.cx, kd.cy, tiles, w.rng, gatesFor(kd), undefined, linkRays(w, kd));
  const gate = gates.length > 0 ? gates[0] : -1;
  kd.radii = radii;
  kd.ring = tiles;
  kd.gate = gate;
  kd.gates = gates;
  const gi = tiles.indexOf(gate);
  const ordered: number[] = [];
  for (let k = 0; k < tiles.length; k++) ordered.push(tiles[(gi + k) % tiles.length]);
  for (const idx of ordered) {
    const x = idx % w.size;
    const y = (idx - x) / w.size;
    if (w.bld[idx] !== B.NONE) continue;
    if (gates.indexOf(idx) >= 0) kd.plan.push(item(B.GATE, 0, x, y, 3, 0, 4, 1, false));
    else kd.plan.push(item(B.PALISADE, 0, x, y, 1, 0, 2.5, 1, false));
  }
}

export function planStone(w: World, kd: Kingdom): void {
  const pm = planMap(w, kd);
  let bestX = -1;
  let bestY = -1;
  let bestD = 1e9;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const x = kd.cx + dx;
      const y = kd.cy + dy;
      const d = Math.hypot(dx + 0.5, dy + 0.5);
      if (d < 2.5 || d > 6.5) continue;
      let ok = true;
      for (let oy = 0; oy < 2 && ok; oy++) for (let ox = 0; ox < 2 && ok; ox++) ok = canBuildAt(w, x + ox, y + oy, B.KEEP, 0) && pm[(y + oy) * w.size + x + ox] === undefined;
      const score = d + w.rng.next() * 1.5;
      if (ok && score < bestD) {
        bestD = score;
        bestX = x;
        bestY = y;
      }
    }
  }
  if (bestX >= 0) {
    for (let v = 0; v < 4; v++) kd.plan.push(item(B.KEEP, v, bestX + (v % 2), bestY + (v >> 1), 0, 3, 6, 2, false));
  }
  const gates = gatesOf(kd);
  for (const idx of kd.ring) {
    const x = idx % w.size;
    const y = (idx - x) / w.size;
    if (gates.indexOf(idx) >= 0) kd.plan.push(item(B.GATE, 1, x, y, 0, 4, 6, 2, false));
    else if (w.bld[idx] === B.PALISADE || w.bld[idx] === B.NONE) kd.plan.push(item(B.WALL, 0, x, y, 0, 1, 3.5, 2, false));
  }
}

// A second stone wall a few tiles outside the first one. The first wall stays up as an inner wall with its own gates.
// The outer wall keeps at least three tiles from the inner wall along the rays (so on an angled stretch it is still two tiles away), and no tile of it touches the inner wall,
// so the gap between the walls is a lane that people can walk, and no pocket closes in on a gate. A tile that nobody can walk to or stand beside is left out, as in planPalisade.
// The gates of the outer wall stand on the same avenues as the gates of the inner wall, so every street runs out through both walls; with fewer than two
// gates on the inner wall (a wall from an old save) the outer wall gets two gates on the best avenues.
export function planOuterWall(w: World, kd: Kingdom): void {
  const inner = kd.radii;
  const innerRing = new Set(kd.ring);
  let maxIn = 9;
  if (inner) for (const r of inner) maxIn = Math.max(maxIn, r);
  const baseR = Math.min(19, Math.ceil(maxIn) + 5);
  const radii = computeRingRadii(w, kd.cx, kd.cy, baseR, w.rng);
  if (inner) for (let i = 0; i < RAYS; i++) radii[i] = Math.max(radii[i], Math.min(inner[i] + 3, 22));
  const reach = walkableFrom(w, kd.cx, kd.cy, 30);
  const cand = ringTiles(w, radii, kd.cx, kd.cy).filter((idx) => {
    if (!reach.has(idx)) return false;
    const n = w.size;
    const x = idx % n;
    const y = (idx - x) / n;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx >= 0 && y + dy >= 0 && x + dx < n && y + dy < n && innerRing.has((y + dy) * n + x + dx)) return false;
      }
    }
    return true;
  });
  const candSet = new Set(cand);
  const tiles = cand.filter((idx) => standable(w, candSet, reach, idx));
  const avenues: number[] = [];
  for (const g of gatesOf(kd)) {
    const r = avenueRay(kd, w.size, g);
    if (avenues.indexOf(r) < 0) avenues.push(r);
  }
  const gates = avenues.length >= 2 ? pickGates(w, radii, kd.cx, kd.cy, tiles, w.rng, avenues.length, avenues) : pickGates(w, radii, kd.cx, kd.cy, tiles, w.rng, Math.max(2, gatesFor(kd)), undefined, linkRays(w, kd));
  const gate = gates.length > 0 ? gates[0] : -1;
  kd.radii = radii;
  kd.ring = tiles;
  kd.gate = gate;
  kd.gates = gates;
  const gi = tiles.indexOf(gate);
  for (let k = 0; k < tiles.length; k++) {
    const idx = tiles[(gi + k) % tiles.length];
    if (w.bld[idx] !== B.NONE) continue;
    const x = idx % w.size;
    const y = (idx - x) / w.size;
    if (gates.indexOf(idx) >= 0) kd.plan.push(item(B.GATE, 1, x, y, 0, 4, 6, 3, false));
    else kd.plan.push(item(B.WALL, 0, x, y, 0, 1, 3.5, 3, false));
  }
}
