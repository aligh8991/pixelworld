import { T, B, SOLID, isFarmable } from '../shared/constants';
import { touch } from './world';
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

export function computeRingRadii(w: World, cx: number, cy: number, baseR: number, rng: Rng): number[] {
  const radii: number[] = [];
  const phase = rng.next() * Math.PI * 2;
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    const jitter = 1 + 0.16 * Math.sin(a * 3 + phase) + 0.08 * Math.sin(a * 5 + phase * 2);
    const target = baseR * jitter;
    let d = 2;
    while (d < target) {
      const x = Math.round(cx + Math.cos(a) * (d + 1));
      const y = Math.round(cy + Math.sin(a) * (d + 1));
      if (!wallable(w, x, y)) break;
      d++;
    }
    radii.push(Math.max(3, d));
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

export function pickGate(w: World, radii: number[], cx: number, cy: number, tiles: number[], rng: Rng): number {
  if (tiles.length === 0) return -1;
  let best = -1;
  let bestScore = -1;
  for (let i = 0; i < RAYS; i += 2) {
    const a = (i / RAYS) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * (radii[i] + 4));
    const py = Math.round(cy + Math.sin(a) * (radii[i] + 4));
    let score = rng.next() * 2;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (wallable(w, px + dx, py + dy)) score++;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  const a = (best / RAYS) * Math.PI * 2;
  const gx = cx + Math.cos(a) * radii[best];
  const gy = cy + Math.sin(a) * radii[best];
  const set = new Set(tiles);
  let gi = tiles[0];
  let gd = 1e9;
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
  }
  return gd < 1e9 ? gi : fallback;
}

// A gate on a corner seals the whole village. If a kingdom has one, move the gate to the nearest straight stretch of wall.
export function ensureGate(w: World, kd: Kingdom): void {
  if (kd.gate < 0 || kd.ring.length === 0) return;
  const set = new Set(kd.ring);
  if (gateAxis(w, set, kd.gate) > 0) return;
  const n = w.size;
  const gx = kd.gate % n;
  const gy = (kd.gate - gx) / n;
  let best = -1;
  let bd = 1e9;
  for (const idx of kd.ring) {
    if (gateAxis(w, set, idx) === 0) continue;
    const x = idx % n;
    const y = (idx - x) / n;
    const d = (x - gx) * (x - gx) + (y - gy) * (y - gy);
    if (d < bd) {
      bd = d;
      best = idx;
    }
  }
  if (best < 0) return;
  const stone = kd.stage >= 2;
  const wallType = stone ? B.WALL : B.PALISADE;
  for (const p of kd.plan) {
    if (p.x === gx && p.y === gy && p.t === B.GATE) {
      p.t = wallType;
      p.v = 0;
    }
  }
  if (w.bld[kd.gate] === B.GATE) {
    w.bld[kd.gate] = w.bvar[kd.gate] === 1 ? B.WALL : B.PALISADE;
    w.bvar[kd.gate] = 0;
  }
  touch(w, kd.gate);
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
  kd.gate = best;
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

// A 2x2 house needs free ground under it and an empty one-tile ring around it, so houses never touch each other or fields.
export function houseFits(w: World, kd: Kingdom, x: number, y: number, pm: Record<number, number>): boolean {
  const n = w.size;
  for (let dy = -1; dy <= 2; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (!inBounds(w, xx, yy)) return false;
      const idx = yy * n + xx;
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

// A field may touch other fields but keeps clear of houses, the village center, stockpiles and walls.
export function farmFits(w: World, kd: Kingdom, x: number, y: number, pm: Record<number, number>): boolean {
  if (!canBuildAt(w, x, y, B.FARM, 0)) return false;
  const n = w.size;
  const here = y * n + x;
  if (pm[here] !== undefined) return false;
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
  const tiles = ringTiles(w, radii, kd.cx, kd.cy);
  const gate = pickGate(w, radii, kd.cx, kd.cy, tiles, w.rng);
  kd.radii = radii;
  kd.ring = tiles;
  kd.gate = gate;
  const gi = tiles.indexOf(gate);
  const ordered: number[] = [];
  for (let k = 0; k < tiles.length; k++) ordered.push(tiles[(gi + k) % tiles.length]);
  for (const idx of ordered) {
    const x = idx % w.size;
    const y = (idx - x) / w.size;
    if (w.bld[idx] !== B.NONE) continue;
    if (idx === gate) kd.plan.push(item(B.GATE, 0, x, y, 3, 0, 4, 1, false));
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
  for (const idx of kd.ring) {
    const x = idx % w.size;
    const y = (idx - x) / w.size;
    if (idx === kd.gate) kd.plan.push(item(B.GATE, 1, x, y, 0, 4, 6, 2, false));
    else if (w.bld[idx] === B.PALISADE || w.bld[idx] === B.NONE) kd.plan.push(item(B.WALL, 0, x, y, 0, 1, 3.5, 2, false));
  }
}

// A second stone wall a few tiles outside the first one. The first wall stays up as an inner wall with its own gate.
export function planOuterWall(w: World, kd: Kingdom): void {
  const inner = kd.radii;
  let maxIn = 9;
  if (inner) for (const r of inner) maxIn = Math.max(maxIn, r);
  const baseR = Math.min(19, Math.ceil(maxIn) + 5);
  const radii = computeRingRadii(w, kd.cx, kd.cy, baseR, w.rng);
  if (inner) for (let i = 0; i < RAYS; i++) radii[i] = Math.max(radii[i], Math.min(inner[i] + 2, 21));
  const tiles = ringTiles(w, radii, kd.cx, kd.cy);
  const gate = pickGate(w, radii, kd.cx, kd.cy, tiles, w.rng);
  kd.radii = radii;
  kd.ring = tiles;
  kd.gate = gate;
  const gi = tiles.indexOf(gate);
  for (let k = 0; k < tiles.length; k++) {
    const idx = tiles[(gi + k) % tiles.length];
    if (w.bld[idx] !== B.NONE) continue;
    const x = idx % w.size;
    const y = (idx - x) / w.size;
    if (idx === gate) kd.plan.push(item(B.GATE, 1, x, y, 0, 4, 6, 3, false));
    else kd.plan.push(item(B.WALL, 0, x, y, 0, 1, 3.5, 3, false));
  }
}
