import { T, R, B, isForestLike } from '../shared/constants';
import { touch } from './world';
import type { World } from './world';

// A rain cloud drifts across the map for a minute and a half, then fades. Clouds are not saved with the world.
export interface Cloud {
  id: number;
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

// the radius in tiles of the cloud a brush of this size paints: 7.5, 10 and 15 tiles
export function cloudRadius(brush: number): number {
  return 5 + brush * 2.5;
}

// the player paints rain: a cloud already over the spot is kept alive and widened instead of stacking another one
export function summonRain(w: World, x: number, y: number, radius: number): void {
  const list = cloudsOf(w);
  const r = cloudRadius(radius);
  for (const c of list) {
    if (Math.hypot(c.x - x, c.y - y) < Math.max(c.r, r) * 0.6) {
      c.life = c.age + CLOUD_LIFE;
      c.r = Math.max(c.r, r);
      return;
    }
  }
  if (list.length >= MAX_CLOUDS) list.shift();
  list.push({ id: nextId++, x, y, r, vx: 0.01, vy: 0.003, age: 0, life: CLOUD_LIFE });
}

export function clearWeather(w: World, x: number, y: number, radius: number): void {
  const list = cloudsOf(w);
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i];
    if (Math.hypot(c.x - x, c.y - y) <= radius + c.r * 0.6) list.splice(i, 1);
  }
}

// Without clouds this does nothing and never touches the random numbers, so worlds without weather play out exactly as before.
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
        const idx = ty * n + tx;
        const t = w.type[idx];
        if (t === T.LAVA) {
          // rain cools lava into rock
          if (w.rng.chance(0.06 * k)) {
            w.type[idx] = T.MOUNTAIN;
            w.res[idx] = R.ROCK;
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
      }
    }
  }
  if (w.tick % 10 === 0) {
    // fields under the rain bring in extra food for their kingdom
    for (const c of list) {
      const k = intensity(c);
      if (k <= 0) continue;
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
          if (kd && kd.alive) kd.food += 0.2 * k;
        }
      }
    }
  }
}
