export interface Rng {
  next(): number;
  int(n: number): number;
  range(a: number, b: number): number;
  chance(p: number): boolean;
  pick<T>(arr: T[]): T;
  getState(): number;
  setState(s: number): void;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n: number): number => Math.floor(next() * n),
    range: (a: number, b: number): number => a + next() * (b - a),
    chance: (p: number): boolean => next() < p,
    pick: (arr: any[]): any => arr[Math.floor(next() * arr.length)],
    getState: (): number => s,
    setState: (v: number): void => {
      s = v >>> 0;
    },
  };
}

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function parseSeed(text: string): number {
  const t = text.trim();
  if (/^\d{1,9}$/.test(t)) return parseInt(t, 10);
  return hashSeed(t || 'pixelworld');
}
