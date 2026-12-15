import { newImg } from './img';
import type { Img, Sprite } from './img';

// Plants sway by pushing whole rows of pixels sideways, never by bending the art, so every pixel stays on the grid.
export const SWAY_PAD = 3;

const settings = new WeakMap<Sprite, { n: number; crown: boolean }>();

// n is how many pixels the top may move each way (0 = stiff); a crown moves as one block above a still trunk
export function setSway(s: Sprite, n: number, crown = true): Sprite {
  if (!settings.has(s)) settings.set(s, { n, crown });
  return s;
}

export function swayOf(s: Sprite): number {
  const v = settings.get(s);
  return v ? v.n : 2;
}

function crownOf(s: Sprite): boolean {
  const v = settings.get(s);
  return v ? v.crown : true;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// the sprite with every row above its foot pushed sideways by up to `shift` pixels, on a canvas SWAY_PAD wider on each side
export function swayedImg(s: Sprite, shift: number): Img {
  const src = s.img;
  const w = src.w + SWAY_PAD * 2;
  const out = newImg(w, src.h);
  let top = src.h;
  for (let y = 0; y < src.h && top === src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      if (src.px[y * src.w + x] !== 0) {
        top = y;
        break;
      }
    }
  }
  const foot = Math.min(src.h - 1, s.ay);
  const span = Math.max(1, foot - top);
  const crown = crownOf(s);
  for (let y = 0; y < src.h; y++) {
    let off = 0;
    if (shift !== 0 && y < foot) {
      const up = (foot - y) / span;
      let k: number;
      if (crown) {
        const u = clamp01((up - 0.34) / 0.22);
        k = u * u * (3 - 2 * u);
      } else {
        k = Math.pow(clamp01(up), 1.3);
      }
      off = Math.round(shift * k);
    }
    for (let x = 0; x < src.w; x++) {
      const p = src.px[y * src.w + x];
      if (p !== 0) out.px[y * w + x + SWAY_PAD + off] = p;
    }
  }
  return out;
}
