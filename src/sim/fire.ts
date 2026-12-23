import { T, B, R, KIND } from '../shared/constants';
import { touch, queryNear } from './world';
import type { World } from './world';
import { killUnit } from './units';
import { wreck } from './rebuild';
import { cloudsOf, intensity, RAIN, SNOW, HEAT } from './weather';
import type { Cloud } from './weather';
import { lawsOf } from './laws';
import { harmTaken } from './resist';
import { setStatus, STATUS } from './status';

// Fire burns on trees, on wooden buildings (fields, houses, palisades, shops) and on dry grass. Stone walls, gates and the keep do not burn, and neither do sand, rock or fertile ground.
// Grass burns for a short while and does not catch as easily as a tree, and the tile it leaves is fertile ground that cannot burn again until it is changed (as in WorldBox).
// A burning tile lights tiles up to two steps away, hurts anyone standing on it (and sets them burning, see status.ts), and burns out: a tree is gone, a building is wrecked and its kingdom rebuilds it.
// Rain and snow put fire out and keep it from spreading; a patch of heat makes it spread faster. Fires are not saved with the world, and no more than MAX_FIRE tiles burn at a time.
// With the fire law switched off nothing catches fire and burning stops; with the harm law off fire does not hurt people and animals.
// A blessed person takes a third less harm from flames and bolts of lightning, and a cursed person more (see resist.ts).
// Lightning also heats the ground it hits: strikes on the same spot, one soon after the other, melt it into lava (as in WorldBox). It stuns and sets burning whoever it does not kill.
interface Bolt {
  x: number;
  y: number;
  age: number;
}

interface FireState {
  // update steps (half a second each) every tile has left to burn, 0 when it is not on fire
  left: Uint8Array;
  active: number[];
  bolts: Bolt[];
  // how hot the lightning has made some tiles, which cools by itself
  warm: Map<number, number>;
}

const states = new WeakMap<World, FireState>();

export const BOLT_LIFE = 8;
const MAX_FIRE = 6000;
// a strike heats the tile it hits by this much and the tiles around it by a third of it; at LAVA_HEAT a tile melts; every half second a tile cools by COOL_STEP
const STRIKE_HEAT = 45;
const LAVA_HEAT = 180;
const COOL_STEP = 3;
// how long, in ticks, flames and a bolt of lightning set a person burning, and how long a bolt stuns
const FLAME_BURN = 50;
const BOLT_BURN = 60;
const BOLT_STUN = 20;

function stateOf(w: World, create: boolean): FireState | undefined {
  let s = states.get(w);
  if (!s && create) {
    s = { left: new Uint8Array(w.size * w.size), active: [], bolts: [], warm: new Map<number, number>() };
    states.set(w, s);
  }
  return s;
}

function grassy(t: number): boolean {
  return t === T.GRASS || t === T.SAVANNA || t === T.AUTUMN;
}

// how well a tile burns: 0 does not burn at all
export function fuelOf(w: World, idx: number): number {
  const b = w.bld[idx];
  if (b !== B.NONE) {
    if (b === B.WALL || b === B.GATE || b === B.KEEP) return 0;
    return b === B.FARM ? 0.6 : 1.2;
  }
  if (w.res[idx] === R.TREE) return 0.8;
  // bare grass burns, but a tile with an ore, a stone or fertile ground on it does not
  if (w.res[idx] !== R.NONE) return 0;
  const t = w.type[idx];
  return t === T.SAVANNA ? 0.6 : grassy(t) ? 0.45 : 0;
}

function burnSteps(w: World, idx: number): number {
  const b = w.bld[idx];
  if (b === B.NONE) return w.res[idx] === R.TREE ? 14 : 6;
  return b === B.FARM ? 10 : 22;
}

// how hard it rains or snows on a spot, 0 to 1
function wetAt(list: Cloud[], x: number, y: number): number {
  let best = 0;
  for (const c of list) {
    if ((c.kind !== RAIN && c.kind !== SNOW) || Math.hypot(c.x - x, c.y - y) > c.r * 0.9) continue;
    best = Math.max(best, intensity(c));
  }
  return best;
}

function hotAt(list: Cloud[], x: number, y: number): boolean {
  for (const c of list) if (c.kind === HEAT && Math.hypot(c.x - x, c.y - y) <= c.r * 0.9 && intensity(c) > 0.3) return true;
  return false;
}

function light(w: World, st: FireState, idx: number, into: number[]): void {
  if (st.left[idx] !== 0 || !lawsOf(w).fire) return;
  if (st.active.length + (into === st.active ? 0 : into.length) >= MAX_FIRE) return;
  st.left[idx] = burnSteps(w, idx);
  into.push(idx);
}

// the player sets fire to the trees, grass and buildings around a spot
export function igniteArea(w: World, x: number, y: number, radius: number): void {
  const n = w.size;
  const st = stateOf(w, true) as FireState;
  const r = Math.max(0.5, radius);
  for (let ty = Math.max(0, Math.floor(y - r)); ty <= Math.min(n - 1, Math.ceil(y + r)); ty++) {
    for (let tx = Math.max(0, Math.floor(x - r)); tx <= Math.min(n - 1, Math.ceil(x + r)); tx++) {
      if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) > r) continue;
      const idx = ty * n + tx;
      if (fuelOf(w, idx) > 0 && w.rng.chance(0.8)) light(w, st, idx, st.active);
    }
  }
}

export function extinguishArea(w: World, x: number, y: number, radius: number): void {
  const st = stateOf(w, false);
  if (!st) return;
  const n = w.size;
  const r = Math.max(0.5, radius);
  for (let ty = Math.max(0, Math.floor(y - r)); ty <= Math.min(n - 1, Math.ceil(y + r)); ty++) {
    for (let tx = Math.max(0, Math.floor(x - r)); tx <= Math.min(n - 1, Math.ceil(x + r)); tx++) {
      if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= r) st.left[ty * n + tx] = 0;
    }
  }
}

// a strike heats the tile it hits and the ones around it, and a tile that has had enough of it melts into lava
function warmUp(w: World, st: FireState, cx: number, cy: number): void {
  const n = w.size;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = cx + dx;
      const ty = cy + dy;
      if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
      const idx = ty * n + tx;
      const t = w.type[idx];
      if (t <= T.OCEAN || t === T.LAVA || w.bld[idx] !== B.NONE) continue;
      const v = (st.warm.get(idx) || 0) + (dx === 0 && dy === 0 ? STRIKE_HEAT : STRIKE_HEAT / 3);
      if (v >= LAVA_HEAT) {
        st.warm.delete(idx);
        st.left[idx] = 0;
        w.type[idx] = T.LAVA;
        w.res[idx] = R.NONE;
        w.bvar[idx] = 0;
        touch(w, idx);
      } else {
        st.warm.set(idx, v);
      }
    }
  }
}

// a bolt from the sky: it always lights what it hits, usually lights what is next to it, heats the ground, and kills anyone close to it
export function lightning(w: World, x: number, y: number): void {
  const n = w.size;
  const st = stateOf(w, true) as FireState;
  st.bolts.push({ x, y, age: 0 });
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = cx + dx;
      const ty = cy + dy;
      if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
      const idx = ty * n + tx;
      if (fuelOf(w, idx) > 0 && (dx === 0 && dy === 0 ? true : w.rng.chance(0.8))) light(w, st, idx, st.active);
    }
  }
  if (lawsOf(w).fire) warmUp(w, st, cx, cy);
  if (!lawsOf(w).harm) return;
  const u = w.units;
  queryNear(w, x, y, 1.4, (j: number) => {
    if (u.alive[j] === 0 || u.kind[j] >= KIND.FISHBOAT) return;
    u.hp[j] -= harmTaken(w, j, 70);
    if (u.hp[j] <= 0) {
      killUnit(w, j, 'lightning');
    } else {
      setStatus(w, j, STATUS.BURNING, BOLT_BURN);
      setStatus(w, j, STATUS.STUNNED, BOLT_STUN);
    }
  });
}

function burnOut(w: World, idx: number): void {
  const n = w.size;
  if (w.bld[idx] !== B.NONE) {
    wreck(w, idx % n, Math.floor(idx / n));
  } else if (w.res[idx] === R.TREE) {
    w.res[idx] = R.NONE;
    touch(w, idx);
  } else if (w.res[idx] === R.NONE && grassy(w.type[idx])) {
    // burnt grass is fertile ground, which does not burn
    w.res[idx] = R.FERTILE;
    touch(w, idx);
  }
}

// Without fire or a patch of heat this does nothing and never touches the random numbers, so worlds without them play out exactly as before.
export function updateFire(w: World): void {
  const st = stateOf(w, false);
  const clouds = cloudsOf(w);
  let hasHeat = false;
  for (const c of clouds) if (c.kind === HEAT) hasHeat = true;
  if (!st && !hasHeat) return;
  if (st && st.bolts.length > 0) {
    for (const b of st.bolts) b.age++;
    st.bolts = st.bolts.filter((b) => b.age < BOLT_LIFE);
  }
  if (!lawsOf(w).fire) {
    // with the fire law off every fire goes out
    if (st && st.active.length > 0) {
      for (const idx of st.active) st.left[idx] = 0;
      st.active.length = 0;
    }
    return;
  }
  if (w.tick % 5 !== 0) return;
  const n = w.size;
  if (st && st.warm.size > 0) {
    const warm = st.warm;
    warm.forEach((v: number, k: number) => {
      if (v <= COOL_STEP) warm.delete(k);
      else warm.set(k, v - COOL_STEP);
    });
  }
  if (hasHeat) {
    // on ground that is under heat, dry trees and grass sometimes catch fire by themselves
    for (const c of clouds) {
      const k = intensity(c);
      if (c.kind !== HEAT || k < 0.5) continue;
      const s = stateOf(w, true) as FireState;
      for (let i = 0; i < 4; i++) {
        const a = w.rng.next() * Math.PI * 2;
        const d = Math.sqrt(w.rng.next()) * c.r;
        const tx = Math.floor(c.x + Math.cos(a) * d);
        const ty = Math.floor(c.y + Math.sin(a) * d);
        if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
        const idx = ty * n + tx;
        if (w.bld[idx] === B.NONE && fuelOf(w, idx) > 0 && w.rng.chance(0.003 * k)) light(w, s, idx, s.active);
      }
    }
  }
  const fire = stateOf(w, false);
  if (!fire || fire.active.length === 0) return;
  const harm = lawsOf(w).harm;
  const u = w.units;
  const a = fire.active;
  const born: number[] = [];
  let write = 0;
  for (let i = 0; i < a.length; i++) {
    const idx = a[i];
    if (fire.left[idx] === 0) continue;
    const x = idx % n;
    const y = (idx - x) / n;
    const wet = wetAt(clouds, x + 0.5, y + 0.5);
    if (wet > 0 && w.rng.chance(0.35 * wet)) {
      fire.left[idx] = 0;
      continue;
    }
    // everyone standing in the flames is hurt, and set burning
    if (harm) {
      queryNear(w, x + 0.5, y + 0.5, 0.9, (j: number) => {
        if (u.alive[j] === 0 || u.kind[j] >= KIND.FISHBOAT) return;
        u.hp[j] -= harmTaken(w, j, 8);
        if (u.hp[j] <= 0) killUnit(w, j, 'fire');
        else setStatus(w, j, STATUS.BURNING, FLAME_BURN);
      });
    }
    const hot = hotAt(clouds, x + 0.5, y + 0.5) ? 1.8 : 1;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 === 0 || d2 > 5) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
        const t = ty * n + tx;
        if (fire.left[t] !== 0) continue;
        const fuel = fuelOf(w, t);
        if (fuel === 0 || wetAt(clouds, tx + 0.5, ty + 0.5) > 0.2) continue;
        if (w.rng.chance((0.07 * fuel * hot) / d2)) light(w, fire, t, born);
      }
    }
    fire.left[idx]--;
    if (fire.left[idx] === 0) burnOut(w, idx);
    else a[write++] = idx;
  }
  a.length = write;
  for (const b of born) a.push(b);
}

// the burning tiles as x, y pairs, for drawing (at most 4000)
export function fireTiles(w: World): number[] {
  const st = stateOf(w, false);
  const out: number[] = [];
  if (!st) return out;
  const n = w.size;
  for (const idx of st.active) {
    if (st.left[idx] === 0) continue;
    out.push(idx % n, Math.floor(idx / n));
    if (out.length >= 4000) break;
  }
  return out;
}

// the lightning bolts on screen, as x, y, age triples
export function boltList(w: World): number[] {
  const st = stateOf(w, false);
  const out: number[] = [];
  if (st) for (const b of st.bolts) out.push(b.x, b.y, b.age);
  return out;
}
