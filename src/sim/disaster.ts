import { T, R, B, KIND } from '../shared/constants';
import { touch } from './world';
import type { World } from './world';
import { killUnit } from './units';
import { wreck } from './rebuild';
import { igniteArea } from './fire';
import { lawsOf } from './laws';

// Big disasters last a few seconds. A meteor falls for 8 ticks and then hits: it wrecks everything in its crater, turns the middle of it into lava,
// kills what stands in it, hurts what is near it and sets fire to what can burn around it. An earthquake shakes an area for five seconds: buildings collapse,
// trees fall, hills rise out of flat land and people are hurt. With the harm law switched off they leave people and animals alone.
// Disasters are not saved with the world.
export const METEOR = 0;
export const QUAKE = 1;
export const METEOR_FALL = 8;
export const METEOR_LIFE = 30;
export const QUAKE_LIFE = 50;
export const MAX_EFFECTS = 10;

export interface Effect {
  kind: number;
  x: number;
  y: number;
  r: number;
  age: number;
  life: number;
}

const byWorld = new WeakMap<World, Effect[]>();

export function effectsOf(w: World): Effect[] {
  let list = byWorld.get(w);
  if (!list) {
    list = [];
    byWorld.set(w, list);
  }
  return list;
}

// a disaster that is already going on near the spot is not started a second time while the player drags over it
function busy(list: Effect[], kind: number, x: number, y: number, r: number): boolean {
  for (const e of list) if (e.kind === kind && Math.hypot(e.x - x, e.y - y) < r * 0.6 && e.age < e.life * 0.6) return true;
  return false;
}

export function summonMeteor(w: World, x: number, y: number, radius: number): void {
  const list = effectsOf(w);
  const r = 2 + radius * 1.5;
  if (busy(list, METEOR, x, y, r) || list.length >= MAX_EFFECTS) return;
  list.push({ kind: METEOR, x, y, r, age: 0, life: METEOR_LIFE });
}

export function summonQuake(w: World, x: number, y: number, radius: number): void {
  const list = effectsOf(w);
  const r = 4 + radius * 3;
  if (busy(list, QUAKE, x, y, r) || list.length >= MAX_EFFECTS) return;
  list.push({ kind: QUAKE, x, y, r, age: 0, life: QUAKE_LIFE });
}

function impact(w: World, e: Effect): void {
  const n = w.size;
  const r = e.r;
  const reach = r * 1.8;
  for (let ty = Math.max(0, Math.floor(e.y - reach)); ty <= Math.min(n - 1, Math.ceil(e.y + reach)); ty++) {
    for (let tx = Math.max(0, Math.floor(e.x - reach)); tx <= Math.min(n - 1, Math.ceil(e.x + reach)); tx++) {
      const d = Math.hypot(tx + 0.5 - e.x, ty + 0.5 - e.y);
      if (d > r) continue;
      const idx = ty * n + tx;
      if (w.type[idx] <= T.OCEAN) continue;
      if (w.bld[idx] !== B.NONE) wreck(w, tx, ty);
      // the village center cannot be destroyed, so the ground under it stays
      if (w.bld[idx] !== B.NONE) continue;
      w.res[idx] = R.NONE;
      if (d <= r * 0.45) w.type[idx] = T.LAVA;
      touch(w, idx);
    }
  }
  if (lawsOf(w).harm) {
    const u = w.units;
    for (let i = 0; i < u.count; i++) {
      if (u.alive[i] === 0 || u.kind[i] >= KIND.FISHBOAT) continue;
      const d = Math.hypot(u.x[i] - e.x, u.y[i] - e.y);
      if (d <= r * 1.2) {
        killUnit(w, i, 'meteor');
      } else if (d <= r * 2.2) {
        u.hp[i] -= 40;
        if (u.hp[i] <= 0) killUnit(w, i, 'meteor');
      }
    }
  }
  // what can burn around the crater catches fire
  igniteArea(w, e.x, e.y, reach);
}

function shake(w: World, e: Effect): void {
  const n = w.size;
  const fade = 1 - e.age / e.life;
  const samples = Math.max(8, Math.round((e.r * e.r) / 6));
  for (let s = 0; s < samples; s++) {
    const a = w.rng.next() * Math.PI * 2;
    const d = Math.sqrt(w.rng.next()) * e.r;
    const tx = Math.floor(e.x + Math.cos(a) * d);
    const ty = Math.floor(e.y + Math.sin(a) * d);
    if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
    const idx = ty * n + tx;
    const t = w.type[idx];
    if (t <= T.OCEAN || t === T.LAVA) continue;
    if (w.bld[idx] !== B.NONE) {
      if (w.rng.chance(0.04 + 0.18 * fade)) wreck(w, tx, ty);
      continue;
    }
    if (w.res[idx] === R.TREE && w.reserved[idx] === 0 && w.rng.chance(0.05)) {
      w.res[idx] = R.NONE;
      touch(w, idx);
    }
    // the ground heaves: flat land rises into hills, and hills into mountains
    if (w.rng.chance(0.03)) {
      if (t === T.HILLS) {
        w.type[idx] = T.MOUNTAIN;
        w.res[idx] = w.rng.chance(0.3) ? R.ROCK : R.NONE;
        touch(w, idx);
      } else if (t !== T.MOUNTAIN && t !== T.SNOW && t !== T.SWAMP) {
        w.type[idx] = T.HILLS;
        w.res[idx] = w.rng.chance(0.12) ? R.ROCK : R.NONE;
        touch(w, idx);
      }
    }
  }
  if (!lawsOf(w).harm) return;
  const u = w.units;
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0 || u.kind[i] >= KIND.FISHBOAT) continue;
    if (Math.hypot(u.x[i] - e.x, u.y[i] - e.y) > e.r) continue;
    if (w.rng.chance(0.08 + 0.15 * fade)) {
      u.hp[i] -= 30;
      if (u.hp[i] <= 0) killUnit(w, i, 'earthquake');
    }
  }
}

// Without a disaster this does nothing and never touches the random numbers, so worlds without them play out exactly as before.
export function updateDisasters(w: World): void {
  const list = effectsOf(w);
  if (list.length === 0) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    e.age++;
    if (e.kind === METEOR && e.age === METEOR_FALL) impact(w, e);
    else if (e.kind === QUAKE && e.age % 5 === 0 && e.age <= e.life - 10) shake(w, e);
    if (e.age >= e.life) list.splice(i, 1);
  }
}
