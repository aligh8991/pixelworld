import { T, R, B, isForestLike } from '../shared/constants';
import { touch } from './world';
import type { World } from './world';
import { lawsOf } from './laws';

export const RAIN = 0;
export const SNOW = 1;
export const HEAT = 2;

// which weather each brush paints
export const WEATHER_KIND: Record<'rain' | 'snow' | 'heat', number> = { rain: RAIN, snow: SNOW, heat: HEAT };

// A weather cloud (or a heat wave) drifts across the map for a minute and a half, then fades. Weather is not saved with the world.
export interface Cloud {
  id: number;
  kind: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

export const MAX_CLOUDS = 14;
export const CLOUD_LIFE = 900;
// how fast a new cloud drifts, in tiles for each tick (it was 0.01 and 0.003 before, which was too slow to see)
export const CLOUD_SPEED_X = 0.025;
export const CLOUD_SPEED_Y = 0.008;

const byWorld = new WeakMap<World, Cloud[]>();
let nextId = 1;

export function cloudsOf(w: World): Cloud[] {
  let list = byWorld.get(w);
  if (!list) {
    list = [];
    byWorld.set(w, list);
  }
  return list;
}

// 0 to 1: a cloud thickens over its first six seconds and thins out over its last twelve
export function intensity(c: Cloud): number {
  return Math.max(0, Math.min(1, c.age / 60, (c.life - c.age) / 120));
}

// the radius in tiles of the cloud a brush of this size paints: 12, 16 and 24 tiles
export function cloudRadius(brush: number): number {
  return 8 + brush * 4;
}

// The player paints weather: a cloud of the same kind already over the spot is kept alive and widened instead of stacking another one.
export function summonWeather(w: World, kind: number, x: number, y: number, radius: number): void {
  const list = cloudsOf(w);
  const r = cloudRadius(radius);
  for (const c of list) {
    if (c.kind === kind && Math.hypot(c.x - x, c.y - y) < Math.max(c.r, r) * 0.6) {
      c.life = c.age + CLOUD_LIFE;
      c.r = Math.max(c.r, r);
      return;
    }
  }
  if (list.length >= MAX_CLOUDS) list.shift();
  list.push({ id: nextId++, kind, x, y, r, vx: CLOUD_SPEED_X, vy: CLOUD_SPEED_Y, age: 0, life: CLOUD_LIFE });
}

export function clearWeather(w: World, x: number, y: number, radius: number): void {
  const list = cloudsOf(w);
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i];
    if (Math.hypot(c.x - x, c.y - y) <= radius + c.r * 0.6) list.splice(i, 1);
  }
}

// where the ground goes under cold and under heat, one step at a time
const COLD: Record<number, number> = {
  [T.DESERT]: T.SAVANNA,
  [T.SAVANNA]: T.GRASS,
  [T.JUNGLE]: T.FOREST,
  [T.GRASS]: T.TUNDRA,
  [T.FOREST]: T.TAIGA,
  [T.AUTUMN]: T.TAIGA,
  [T.SWAMP]: T.TUNDRA,
  [T.TUNDRA]: T.SNOW,
  [T.TAIGA]: T.SNOW,
};
const WARM: Record<number, number> = {
  [T.SNOW]: T.TUNDRA,
  [T.TUNDRA]: T.GRASS,
  [T.TAIGA]: T.FOREST,
  [T.SWAMP]: T.GRASS,
  [T.GRASS]: T.SAVANNA,
  [T.FOREST]: T.GRASS,
  [T.AUTUMN]: T.GRASS,
  [T.JUNGLE]: T.SAVANNA,
  [T.SAVANNA]: T.DESERT,
};

// one sample of ground under a cloud
function sample(w: World, c: Cloud, k: number, idx: number): void {
  const t = w.type[idx];
  if (t <= T.OCEAN) return;
  if (c.kind === RAIN) {
    if (t === T.LAVA) {
      // rain cools lava into rock
      if (w.rng.chance(0.06 * k)) {
        w.type[idx] = T.MOUNTAIN;
        w.res[idx] = R.ROCK;
        w.bvar[idx] = 0;
        touch(w, idx);
      }
    } else if (w.bld[idx] === B.NONE && w.res[idx] === R.NONE && w.reserved[idx] === 0) {
      if (isForestLike(t)) {
        if (w.rng.chance(0.2 * k)) {
          w.res[idx] = R.TREE;
          touch(w, idx);
        }
      } else if (t === T.GRASS) {
        if (w.rng.chance(0.04 * k)) {
          w.res[idx] = R.FERTILE;
          touch(w, idx);
        }
      }
    }
    return;
  }
  if (t === T.LAVA) {
    // frost cools lava too, heat leaves it alone
    if (c.kind === SNOW && w.rng.chance(0.05 * k)) {
      w.type[idx] = T.MOUNTAIN;
      w.res[idx] = R.ROCK;
      w.bvar[idx] = 0;
      touch(w, idx);
    }
    return;
  }
  if (w.bld[idx] !== B.NONE) return;
  const next = (c.kind === SNOW ? COLD : WARM)[t];
  if (next !== undefined && w.rng.chance(0.04 * k)) {
    // snow and the ground under it keep the same height: the mark of mountain snow goes with the snow
    if (t === T.SNOW) w.bvar[idx] = 0;
    w.type[idx] = next;
    // a desert has no trees or fields
    if (next === T.DESERT && w.reserved[idx] === 0) w.res[idx] = R.NONE;
    touch(w, idx);
  } else if (c.kind === HEAT && w.res[idx] === R.TREE && w.reserved[idx] === 0 && (t === T.GRASS || t === T.SAVANNA || t === T.DESERT) && w.rng.chance(0.015 * k)) {
    // trees dry out on parched land
    w.res[idx] = R.NONE;
    touch(w, idx);
  }
}

// Without weather this does nothing and never touches the random numbers, so worlds without it play out exactly as before.
// With the weather law switched off the clouds still drift and are drawn, but they change nothing on the ground.
export function updateWeather(w: World): void {
  const list = cloudsOf(w);
  if (list.length === 0) return;
  const n = w.size;
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i];
    c.age++;
    c.x += c.vx;
    c.y += c.vy;
    if (c.age >= c.life || c.x < -c.r || c.y < -c.r || c.x > n + c.r || c.y > n + c.r) list.splice(i, 1);
  }
  if (!lawsOf(w).weather) return;
  if (w.tick % 5 === 0) {
    for (const c of list) {
      const k = intensity(c);
      if (k <= 0) continue;
      // a bigger cloud covers more ground, so it gets more samples per round
      const samples = Math.max(6, Math.round((c.r * c.r) / 12));
      for (let s = 0; s < samples; s++) {
        const a = w.rng.next() * Math.PI * 2;
        const d = Math.sqrt(w.rng.next()) * c.r;
        const tx = Math.floor(c.x + Math.cos(a) * d);
        const ty = Math.floor(c.y + Math.sin(a) * d);
        if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
        sample(w, c, k, ty * n + tx);
      }
    }
  }
  if (w.tick % 10 === 0) {
    // fields under the weather: rain brings extra food, frost and heat cost some
    for (const c of list) {
      const k = intensity(c);
      if (k <= 0) continue;
      const gain = c.kind === RAIN ? 0.2 : c.kind === SNOW ? -0.15 : -0.1;
      const x0 = Math.max(0, Math.floor(c.x - c.r));
      const x1 = Math.min(n - 1, Math.ceil(c.x + c.r));
      const y0 = Math.max(0, Math.floor(c.y - c.r));
      const y1 = Math.min(n - 1, Math.ceil(c.y + c.r));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * n + x;
          if (w.bld[idx] !== B.FARM || Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) > c.r) continue;
          const ow = w.owner[idx];
          const kd = ow >= 0 ? w.kingdoms[ow] : null;
          if (kd && kd.alive) kd.food = Math.max(0, kd.food + gain * k);
        }
      }
    }
  }
}
