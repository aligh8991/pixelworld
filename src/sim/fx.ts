import type { World } from './world';

// The queue of things to draw (see shared/fx.ts). The simulation adds to it, the worker empties it every frame it sends.
// The queue is capped, so a great disaster cannot fill it without end; the rest are simply not drawn.
const queues = new WeakMap<World, number[]>();
const MAX_QUEUED = 600 * 5;

export function pushFx(w: World, kind: number, x: number, y: number, a: number, b: number): void {
  let q = queues.get(w);
  if (!q) {
    q = [];
    queues.set(w, q);
  }
  if (q.length >= MAX_QUEUED) return;
  q.push(kind, x, y, a, b);
}

// everything queued since the last time, which is then forgotten
export function drainFx(w: World): number[] {
  const q = queues.get(w);
  if (!q || q.length === 0) return [];
  queues.set(w, []);
  return q;
}
