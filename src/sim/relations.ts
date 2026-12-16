import type { World } from './world';

// What kingdoms think of each other. An alliance is a pair of kingdoms; an opinion is a number from -50 to 50 for a pair.
// Neither is saved with the world.
const alliances = new WeakMap<World, Set<number>>();
const opinions = new WeakMap<World, Map<number, number>>();

function key(a: number, b: number): number {
  return a < b ? a * 256 + b : b * 256 + a;
}

function setOf(w: World): Set<number> {
  let s = alliances.get(w);
  if (!s) {
    s = new Set<number>();
    alliances.set(w, s);
  }
  return s;
}

function mapOf(w: World): Map<number, number> {
  let m = opinions.get(w);
  if (!m) {
    m = new Map<number, number>();
    opinions.set(w, m);
  }
  return m;
}

export function allied(w: World, a: number, b: number): boolean {
  return a !== b && setOf(w).has(key(a, b));
}

export function setAlliance(w: World, a: number, b: number, on: boolean): void {
  if (a === b) return;
  if (on) setOf(w).add(key(a, b));
  else setOf(w).delete(key(a, b));
}

export function alliesOf(w: World, id: number): number[] {
  const out: number[] = [];
  setOf(w).forEach((k: number) => {
    const a = k >> 8;
    const b = k & 255;
    if (a === id) out.push(b);
    else if (b === id) out.push(a);
  });
  return out;
}

export function opinionOf(w: World, a: number, b: number): number {
  return mapOf(w).get(key(a, b)) || 0;
}

export function addOpinion(w: World, a: number, b: number, delta: number): void {
  if (a === b) return;
  const next = Math.max(-50, Math.min(50, opinionOf(w, a, b) + delta));
  mapOf(w).set(key(a, b), next);
}
