import { DT, ST, KIND_SPEED, KIND_HUNGER, SOLID } from '../shared/constants';
import { CREATURES, isPredator, domainOf, DOMAIN } from '../shared/creatures';
import { enters } from '../shared/habitat';
import { queryNear } from './world';
import { spawnUnit } from './units';
import { hit } from './combat';
import type { World } from './world';

// The animals: the ones that graze wander and breed; a predator is hungry and hunts what it meets on the land (whatever is not a predator itself). What differs from one animal to another is in the table of creatures (see creatures.ts).
// They move straight (no paths), each in its own domain (see enters in shared/habitat.ts): the land animals never on water, lava or mountains or through buildings, the fish only in the sea, the birds anywhere.
function canEnter(w: World, kind: number, x: number, y: number): boolean {
  const n = w.size;
  if (x < 0 || y < 0 || x >= n || y >= n) return false;
  const idx = Math.floor(y) * n + Math.floor(x);
  if (!enters(kind, w.type[idx])) return false;
  return domainOf(kind) !== DOMAIN.LAND || SOLID[w.bld[idx]] === 0;
}

function moveDirect(w: World, i: number, tx: number, ty: number, speed: number): boolean {
  const u = w.units;
  const kind = u.kind[i];
  const dx = tx - u.x[i];
  const dy = ty - u.y[i];
  const dist = Math.hypot(dx, dy);
  const step = speed * DT;
  u.moving[i] = 1;
  if (Math.abs(dx) > 0.02) u.face[i] = dx < 0 ? 1 : 0;
  if (dist <= step) {
    u.x[i] = tx;
    u.y[i] = ty;
    return true;
  }
  const nx = u.x[i] + (dx / dist) * step;
  const ny = u.y[i] + (dy / dist) * step;
  if (canEnter(w, kind, nx, ny)) {
    u.x[i] = nx;
    u.y[i] = ny;
    return false;
  }
  if (canEnter(w, kind, nx, u.y[i])) {
    u.x[i] = nx;
    return false;
  }
  if (canEnter(w, kind, u.x[i], ny)) {
    u.y[i] = ny;
    return false;
  }
  return true;
}

// how many of this kind are alive in the whole world
function countOf(w: World, kind: number): number {
  const u = w.units;
  let n = 0;
  for (let j = 0; j < u.count; j++) if (u.alive[j] === 1 && u.kind[j] === kind) n++;
  return n;
}

export function updateAnimal(w: World, i: number): void {
  const u = w.units;
  const kind = u.kind[i];
  const c = CREATURES[kind];
  const st = u.state[i];
  u.moving[i] = 0;
  const speed = KIND_SPEED[kind];
  if (st === ST.FLEE) {
    u.timer[i] -= DT;
    moveDirect(w, i, u.tx[i], u.ty[i], speed * 1.3);
    if (u.timer[i] <= 0) u.state[i] = ST.IDLE;
    return;
  }
  // young are born to an animal that has room in its herd and in the world (and, for a predator, is fed)
  if (u.timer[i] <= 0 && st === ST.IDLE && w.tick % 5 === 0 && w.rng.chance(c.breed) && (!c.predator || u.hunger[i] < 30)) {
    let near = 0;
    queryNear(w, u.x[i], u.y[i], 6, (j: number) => {
      if (u.kind[j] === kind) near++;
    });
    if (near < c.crowd && w.units.count - w.units.free.length < 1800 && (c.cap === 0 || countOf(w, kind) < c.cap)) {
      spawnUnit(w, kind, u.x[i] + w.rng.range(-1, 1), u.y[i] + w.rng.range(-1, 1), -1, 0);
    }
  }
  if (c.predator) {
    u.hunger[i] += KIND_HUNGER[kind] * DT;
    if (u.hunger[i] > 120) u.hp[i] -= 0.5 * DT;
    if (st === ST.FIGHT) {
      const t = u.target[i];
      if (t < 0 || u.alive[t] === 0) {
        u.state[i] = ST.IDLE;
        return;
      }
      const dx = u.x[t] - u.x[i];
      const dy = u.y[t] - u.y[i];
      const d = Math.hypot(dx, dy);
      if (d > 14) {
        u.state[i] = ST.IDLE;
        u.target[i] = -1;
        return;
      }
      if (d < 0.9) hit(w, i, t);
      else moveDirect(w, i, u.x[t], u.y[t], speed * 1.1);
      return;
    }
    if (u.hunger[i] > 35 && st === ST.IDLE && u.timer[i] <= 0) {
      let best = -1;
      let bd = 1e9;
      queryNear(w, u.x[i], u.y[i], 9, (j: number) => {
        // a hunter on the land goes after what walks on the land: not the fish in the sea, not the birds in the air
        if (u.alive[j] === 0 || isPredator(u.kind[j]) || domainOf(u.kind[j]) !== DOMAIN.LAND) return;
        const d = (u.x[j] - u.x[i]) * (u.x[j] - u.x[i]) + (u.y[j] - u.y[i]) * (u.y[j] - u.y[i]);
        if (d < bd) {
          bd = d;
          best = j;
        }
      });
      if (best >= 0) {
        u.target[i] = best;
        u.state[i] = ST.FIGHT;
        return;
      }
      u.timer[i] = 2;
    }
  }
  if (st === ST.IDLE) {
    u.timer[i] -= DT;
    if (u.timer[i] <= 0) {
      u.tx[i] = u.x[i] + w.rng.range(-5, 5);
      u.ty[i] = u.y[i] + w.rng.range(-5, 5);
      u.state[i] = ST.WALK;
    }
  } else if (st === ST.WALK) {
    if (moveDirect(w, i, u.tx[i], u.ty[i], speed * 0.6)) {
      u.state[i] = ST.IDLE;
      u.timer[i] = w.rng.range(1, 5);
    }
  }
}
