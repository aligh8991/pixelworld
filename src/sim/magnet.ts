import { KIND, ST } from '../shared/constants';
import type { World } from './world';
import { releaseJob } from './units';

// The magnet picks up the people and animals around the spot where you touch and carries them along while you drag. Letting go drops them where they are.
// What is dropped in water drowns and what is dropped in lava burns, like anyone else.
interface Held {
  ids: number[];
  dx: number[];
  dy: number[];
  x: number;
  y: number;
}

export const MAX_HELD = 60;

const held = new WeakMap<World, Held>();

export function heldCount(w: World): number {
  const h = held.get(w);
  return h ? h.ids.length : 0;
}

export function magnet(w: World, phase: 'grab' | 'move' | 'drop', x: number, y: number, radius: number): void {
  if (phase === 'drop') {
    held.delete(w);
    return;
  }
  if (phase === 'move') {
    const h = held.get(w);
    if (h) {
      h.x = x;
      h.y = y;
      place(w, h);
    }
    return;
  }
  const u = w.units;
  const r = radius + 1;
  const near: number[][] = [];
  for (let i = 0; i < u.count; i++) {
    if (u.alive[i] === 0 || u.kind[i] >= KIND.FISHBOAT) continue;
    const d = Math.hypot(u.x[i] - x, u.y[i] - y);
    if (d <= r) near.push([d, i]);
  }
  near.sort((a, b) => a[0] - b[0]);
  const h: Held = { ids: [], dx: [], dy: [], x, y };
  for (let k = 0; k < Math.min(MAX_HELD, near.length); k++) {
    const i = near[k][1];
    releaseJob(w, i);
    h.ids.push(i);
    h.dx.push(u.x[i] - x);
    h.dy.push(u.y[i] - y);
  }
  held.set(w, h);
  place(w, h);
}

function place(w: World, h: Held): void {
  const u = w.units;
  const n = w.size;
  for (let k = 0; k < h.ids.length; k++) {
    const i = h.ids[k];
    if (u.alive[i] === 0) continue;
    u.x[i] = Math.min(n - 0.5, Math.max(0.5, h.x + h.dx[k]));
    u.y[i] = Math.min(n - 0.5, Math.max(0.5, h.y + h.dy[k]));
    u.state[i] = ST.IDLE;
    u.timer[i] = 0.5;
    u.moving[i] = 0;
    u.path[i] = null;
  }
}

// Held people and animals stay in the magnet's hands, however they would have moved. Without a magnet this does nothing.
export function updateMagnet(w: World): void {
  const h = held.get(w);
  if (h) place(w, h);
}
