import { T, B, SOLID } from '../shared/constants';
import type { Rng } from './rng';
import type { World, Kingdom, PlanItem } from './world';

export const RAYS = 48;

export function inBounds(w: World, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < w.size && y < w.size;
}

export function wallable(w: World, x: number, y: number): boolean {
  if (!inBounds(w, x, y)) return false;
  const t = w.type[y * w.size + x];
  return t === T.SAND || t === T.GRASS || t === T.FOREST || t === T.HILLS || t === T.SNOW || t === T.SWAMP;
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
  let gi = tiles[0];
  let gd = 1e9;
  for (const idx of tiles) {
    const x = idx % w.size;
    const y = (idx - x) / w.size;
    const d = (x - gx) * (x - gx) + (y - gy) * (y - gy);
    if (d < gd) {
      gd = d;
      gi = idx;
    }
  }
  return gi;
}

export function stageTrigger(stage: number, stageDone: number, pop: number, houses: number, wood: number, stone: number, attacked: boolean): number {
  if (stage === 0 && pop >= 6 && houses >= 1 && wood >= 12) return 1;
  if (stage === 1 && stageDone === 1) {
    if ((pop >= 14 && houses >= 3 && stone >= 15) || (attacked && stone >= 10)) return 2;
  }
  return 0;
}

export function planHas(kd: Kingdom, x: number, y: number): boolean {
  for (const p of kd.plan) if (p.st < 2 && p.x === x && p.y === y) return true;
  return false;
}

export function canBuildAt(w: World, x: number, y: number, t: number, v: number): boolean {
  if (!inBounds(w, x, y)) return false;
  const idx = y * w.size + x;
  const tt = w.type[idx];
  const b = w.bld[idx];
  if (t === B.FARM) return tt === T.GRASS && b === B.NONE;
  if (t === B.WALL) return wallable(w, x, y) && (b === B.NONE || b === B.PALISADE);
  if (t === B.GATE) return wallable(w, x, y) && (b === B.NONE || (v === 1 && b === B.GATE));
  if (!wallable(w, x, y)) return false;
  return b === B.NONE && SOLID[b] === 0;
}

function item(t: number, v: number, x: number, y: number, wood: number, stone: number, work: number, stage: number, gen: boolean): PlanItem {
  return { t, v, x, y, w: wood, s: stone, work, st: 0, stage, gen };
}

export function planPalisade(w: World, kd: Kingdom): void {
  let maxD = 0;
  for (const p of kd.plan) maxD = Math.max(maxD, Math.hypot(p.x - kd.cx, p.y - kd.cy));
  const baseR = Math.min(13, Math.max(9, Math.ceil(maxD) + 2));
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
      for (let oy = 0; oy < 2 && ok; oy++) for (let ox = 0; ox < 2 && ok; ox++) ok = canBuildAt(w, x + ox, y + oy, B.KEEP, 0) && !planHas(kd, x + ox, y + oy);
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
