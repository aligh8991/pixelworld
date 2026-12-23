import { T, R, B, KIND, KIND_HP } from '../shared/constants';
import { touch, pushEvent } from './world';
import type { World } from './world';
import { killUnit } from './units';
import { wreck } from './rebuild';
import { igniteArea } from './fire';
import { lawsOf, lawOn } from './laws';
import { chanceOf } from './culture';
import { resistance } from './resist';
import { setStatus, STATUS } from './status';

// Big disasters last a few seconds. A meteor falls for 8 ticks and then hits: it wrecks everything in its crater, turns the middle of it into lava with a crust of hills and rock round it,
// kills what stands in it, hurts what is near it (and sets it burning and stuns it, see status.ts) and sets fire to what can burn around it. An earthquake shakes an area for five seconds: buildings collapse,
// trees fall, hills rise out of flat land and people are hurt and stunned. It also splits the ground: jagged fissures run out from its middle, with branches, and every tile on them
// becomes glowing lava (a building on it is wrecked, trees and fields are gone, and people standing in it are killed unless the harm law is off). A fissure cools after a minute or two
// into a ridge of mountain rock, so the quake leaves scars in the map, as in WorldBox. The village center cannot be destroyed, so a fissure goes round it.
// With the harm law switched off they leave people and animals alone. Disasters are not saved with the world, and neither is how long the lava of a fissure has left to cool.
// A blessed person is spared more by them and a cursed person less (see resistance in resist.ts, which fire and lightning use too): the reach of a meteor and the harm of a quake count for them as if it were a third smaller or a third bigger,
// and half of the blessed who would fall into a fissure are pulled back, hurt.
// With the disasters law on (it is off until the player switches it on) a meteor, an earthquake or a fire now and then strikes the land by itself (see randomDisaster).
export const METEOR = 0;
export const QUAKE = 1;
export const METEOR_FALL = 8;
export const METEOR_LIFE = 30;
export const QUAKE_LIFE = 50;
export const MAX_EFFECTS = 10;
// a fissure cools after this many ticks, plus up to this many more depending on the tile, so a whole fissure does not turn to rock at once
export const FISSURE_COOL = 900;
const FISSURE_SPREAD = 600;
const MAX_HEADS = 40;
// the lava of a crater reaches this share of its radius, and the crust of hills round it reaches this share
const CRATER_LAVA = 0.45;
const CRATER_CRUST = 0.72;
// how long, in ticks, a meteor sets people burning and stuns them, and how long the shaking of the ground stuns them
const METEOR_BURN = 60;
const METEOR_STUN = 20;
const QUAKE_STUN = 20;
// With the disasters law on, every ten seconds there is this chance that one strikes: about one in five and a half minutes. It is a meteor in a third of the cases, an earthquake in a third and a fire in the rest.
export const RANDOM_DISASTER_CHANCE = 0.03;
const RANDOM_TRIES = 30;
// how much a disaster is held off from a blessed person, and how much nearer it comes to a cursed person; everyone else is 1 (they live in resist.ts)
export { BLESSED_RESIST, CURSED_RESIST, resistance } from './resist';

// the tip of one crack on its way out from the middle of an earthquake
interface Head {
  x: number;
  y: number;
  a: number;
  left: number;
  depth: number;
}

export interface Effect {
  kind: number;
  x: number;
  y: number;
  r: number;
  age: number;
  life: number;
  heads?: Head[];
}

const byWorld = new WeakMap<World, Effect[]>();
// the lava tiles of the fissures and the tick each one cools at
const fissureByWorld = new WeakMap<World, Map<number, number>>();

export function effectsOf(w: World): Effect[] {
  let list = byWorld.get(w);
  if (!list) {
    list = [];
    byWorld.set(w, list);
  }
  return list;
}

function fissuresOf(w: World): Map<number, number> {
  let m = fissureByWorld.get(w);
  if (!m) {
    m = new Map<number, number>();
    fissureByWorld.set(w, m);
  }
  return m;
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
      if (d <= r * CRATER_LAVA) {
        w.type[idx] = T.LAVA;
      } else if (d <= r * CRATER_CRUST && w.type[idx] !== T.MOUNTAIN && w.type[idx] !== T.LAVA) {
        // the crust of the crater: ground thrown up round the lava, hills with some rock in them
        w.type[idx] = T.HILLS;
        w.bvar[idx] = 0;
        if (w.rng.chance(0.3)) w.res[idx] = R.ROCK;
      }
      touch(w, idx);
    }
  }
  if (lawsOf(w).harm) {
    const u = w.units;
    for (let i = 0; i < u.count; i++) {
      if (u.alive[i] === 0 || u.kind[i] >= KIND.FISHBOAT) continue;
      // the blessed stand farther from the blast and the cursed nearer to it, as far as the blast can tell
      const d = Math.hypot(u.x[i] - e.x, u.y[i] - e.y) * resistance(w, i);
      if (d <= r * 1.2) {
        killUnit(w, i, 'meteor');
      } else if (d <= r * 2.2) {
        u.hp[i] -= 40;
        if (u.hp[i] <= 0) {
          killUnit(w, i, 'meteor');
        } else {
          setStatus(w, i, STATUS.BURNING, METEOR_BURN);
          setStatus(w, i, STATUS.STUNNED, METEOR_STUN);
        }
      }
    }
  }
  // what can burn around the crater catches fire
  igniteArea(w, e.x, e.y, reach);
}

// Runs the cracks of an earthquake a few steps further out, and turns the tiles they cross into lava. Returns the tiles that became lava this time.
// The first time it is called the cracks are started: a star of them from the middle, each with a length. A crack wanders (it turns a little at every step), stops at the sea or at the edge of the map,
// and now and then splits off a shorter crack.
function splitGround(w: World, e: Effect): Set<number> {
  const n = w.size;
  const made = new Set<number>();
  if (!e.heads) {
    const heads: Head[] = [];
    const count = Math.min(14, 6 + Math.round(e.r / 3));
    for (let k = 0; k < count; k++) {
      heads.push({ x: e.x, y: e.y, a: (k / count) * Math.PI * 2 + (w.rng.next() - 0.5) * 0.5, left: Math.max(3, Math.round(e.r * (0.5 + 0.5 * w.rng.next()))), depth: 0 });
    }
    e.heads = heads;
  }
  const heads = e.heads;
  const fissure = fissuresOf(w);
  const steps = Math.max(2, Math.ceil(e.r / 6));
  for (let s = 0; s < steps; s++) {
    const count = heads.length;
    for (let k = 0; k < count; k++) {
      const h = heads[k];
      if (h.left <= 0) continue;
      h.a += (w.rng.next() - 0.5) * 0.8;
      h.x += Math.cos(h.a);
      h.y += Math.sin(h.a);
      h.left--;
      const tx = Math.floor(h.x);
      const ty = Math.floor(h.y);
      if (tx < 0 || ty < 0 || tx >= n || ty >= n) {
        h.left = 0;
        continue;
      }
      const idx = ty * n + tx;
      const t = w.type[idx];
      if (t <= T.OCEAN) {
        h.left = 0;
        continue;
      }
      if (h.depth < 2 && h.left > 2 && heads.length < MAX_HEADS && w.rng.chance(0.12)) {
        heads.push({ x: h.x, y: h.y, a: h.a + (w.rng.chance(0.5) ? -1 : 1) * (0.6 + w.rng.next() * 0.5), left: Math.max(2, Math.floor(h.left * 0.5)), depth: h.depth + 1 });
      }
      if (t === T.LAVA) continue;
      // a building on the fissure falls; the village center cannot, so the crack goes on round it
      if (w.bld[idx] !== B.NONE) wreck(w, tx, ty);
      if (w.bld[idx] !== B.NONE) continue;
      w.type[idx] = T.LAVA;
      w.res[idx] = R.NONE;
      w.bvar[idx] = 0;
      fissure.set(idx, w.tick + FISSURE_COOL + (idx % FISSURE_SPREAD));
      touch(w, idx);
      made.add(idx);
    }
  }
  return made;
}

function shake(w: World, e: Effect): void {
  const n = w.size;
  const fade = 1 - e.age / e.life;
  const split = splitGround(w, e);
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
    const luck = resistance(w, i);
    // whoever stands where the ground splits falls into the lava (half of the blessed are pulled back, hurt)
    if (split.size > 0 && split.has(Math.floor(u.y[i]) * n + Math.floor(u.x[i]))) {
      if (luck > 1 && chanceOf(w, i, 43, 0.5)) u.hp[i] = Math.min(u.hp[i], KIND_HP[u.kind[i]] * 0.2);
      else killUnit(w, i, 'earthquake');
      continue;
    }
    if (Math.hypot(u.x[i] - e.x, u.y[i] - e.y) > e.r) continue;
    if (w.rng.chance((0.08 + 0.15 * fade) / luck)) {
      u.hp[i] -= 30 / luck;
      if (u.hp[i] <= 0) killUnit(w, i, 'earthquake');
      else setStatus(w, i, STATUS.STUNNED, QUAKE_STUN);
    }
  }
}

// the lava of the fissures cools into mountain rock when its time has come; a fissure the player has painted over is forgotten
function coolFissures(w: World, fissure: Map<number, number>): void {
  fissure.forEach((at, idx) => {
    if (w.type[idx] !== T.LAVA) {
      fissure.delete(idx);
    } else if (w.tick >= at) {
      w.type[idx] = T.MOUNTAIN;
      w.res[idx] = (idx & 3) === 0 ? R.ROCK : R.NONE;
      w.bvar[idx] = 0;
      touch(w, idx);
      fissure.delete(idx);
    }
  });
}

// A disaster of its own accord, with the disasters law on: a place on dry land is picked at random (up to thirty tries), and a meteor falls on it, the ground shakes there or a fire breaks out,
// and the history says so. Returns true if one struck. It uses the random numbers of the world only when the law is on.
export function randomDisaster(w: World): boolean {
  const n = w.size;
  let x = -1;
  let y = -1;
  for (let k = 0; k < RANDOM_TRIES; k++) {
    const tx = w.rng.int(n);
    const ty = w.rng.int(n);
    if (w.type[ty * n + tx] > T.OCEAN && w.type[ty * n + tx] !== T.LAVA) {
      x = tx + 0.5;
      y = ty + 0.5;
      break;
    }
  }
  if (x < 0) return false;
  const roll = w.rng.next();
  if (roll < 0.34) {
    summonMeteor(w, x, y, 1.5);
    pushEvent(w, 'info', 'Disaster: a meteor falls from the sky', x, y, -1);
  } else if (roll < 0.67) {
    summonQuake(w, x, y, 1.5);
    pushEvent(w, 'info', 'Disaster: the ground shakes and splits', x, y, -1);
  } else {
    igniteArea(w, x, y, 3);
    pushEvent(w, 'info', 'Disaster: a fire breaks out', x, y, -1);
  }
  return true;
}

// Without a disaster this does nothing and never touches the random numbers, so worlds without them play out exactly as before.
export function updateDisasters(w: World): void {
  if (w.tick % 100 === 0 && lawOn(w, 'disasters') && w.rng.chance(RANDOM_DISASTER_CHANCE)) randomDisaster(w);
  const fissure = fissureByWorld.get(w);
  if (fissure && fissure.size > 0 && w.tick % 10 === 0) coolFissures(w, fissure);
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
