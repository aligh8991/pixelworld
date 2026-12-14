export function rgb(r: number, g: number, b: number): number {
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

export function rgba(r: number, g: number, b: number, a: number): number {
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

export function hexc(h: string): number {
  const n = parseInt(h.slice(1), 16);
  return rgb((n >> 16) & 255, (n >> 8) & 255, n & 255);
}

export function cr(c: number): number {
  return c & 255;
}
export function cg(c: number): number {
  return (c >> 8) & 255;
}
export function cb(c: number): number {
  return (c >> 16) & 255;
}
export function ca(c: number): number {
  return c >>> 24;
}

export function mix(a: number, b: number, t: number): number {
  return rgba(
    Math.round(cr(a) + (cr(b) - cr(a)) * t),
    Math.round(cg(a) + (cg(b) - cg(a)) * t),
    Math.round(cb(a) + (cb(b) - cb(a)) * t),
    255,
  );
}

export const PLUM = hexc('#2a1f2d');
export const WHITE = hexc('#ffffff');

export function dark(c: number, f: number): number {
  return rgb(Math.min(255, Math.round(cr(c) * f)), Math.min(255, Math.round(cg(c) * f)), Math.min(255, Math.round(cb(c) * f)));
}

// darker and slightly purple, used for outlines and shadows
export function shadowTint(c: number, f: number): number {
  return mix(dark(c, f), PLUM, 0.22);
}

export function ramp(list: string[]): number[] {
  return list.map(hexc);
}

export function pick(r: number[], i: number): number {
  return r[Math.max(0, Math.min(r.length - 1, i))];
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function bayer(x: number, y: number): number {
  return BAYER[((y & 3) << 2) | (x & 3)] / 16;
}

export function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hash01(x: number, y: number): number {
  return hash2(x, y) / 4294967296;
}

// five-step ramp (dark to light) built from one base color
export function colorRamp(base: string): number[] {
  const b = hexc(base);
  return [shadowTint(b, 0.5), shadowTint(b, 0.75), b, mix(b, WHITE, 0.22), mix(b, WHITE, 0.45)];
}
