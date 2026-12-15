import { newImg, setPx } from './img';
import type { Img, Sprite } from './img';
import { ca, hexc, mix, rgba } from './color';

// Small water effects: reflections of trees, ships and docks, twinkling glints on open water, rings and wakes around ships.
// They are drawn as sprites in a layer between the sea and the land, so the beach always covers the part of a reflection that falls on land.

export const REFLECT_PAD = 3;
export const REFLECT_PHASES = 3;
const REFLECT_DEPTH_MAX = 26;
// a reflection is a little shorter than the thing it mirrors
const SQUASH = 0.85;
const WATER = hexc('#2f6aa8');

// the sprite flipped upside down below its foot, squashed, tinted like water, fading out, with the rows rippling sideways;
// its top row is the foot of the original, and the image is REFLECT_PAD wider on each side
export function reflectionImg(s: Sprite, phase: number): Img {
  const src = s.img;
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
  const height = Math.max(4, Math.min(REFLECT_DEPTH_MAX, Math.round((foot - top) * SQUASH)));
  const w = src.w + REFLECT_PAD * 2;
  const out = newImg(w, height + 2);
  for (let d = 0; d < height; d++) {
    const y = foot - Math.round(d / SQUASH);
    if (y < top) break;
    // a few broken lines, so the picture looks like moving water
    if ((d + phase) % 5 === 4) continue;
    const t = d / height;
    const off = Math.round(Math.sin(d * 0.9 + phase * 2.1) * (0.5 + 1.3 * t));
    const a = Math.round(255 * 0.8 * (1 - t * 0.85));
    for (let x = 0; x < src.w; x++) {
      const p = src.px[y * src.w + x];
      if (p === 0 || ca(p) < 200) continue;
      const c = mix(p, WATER, 0.45);
      setPx(out, x + REFLECT_PAD + off, d, rgba(c & 255, (c >> 8) & 255, (c >> 16) & 255, a));
    }
  }
  return out;
}

export const GLINT_FRAMES = 3;

// a tiny sparkle on the water: a dot, a plus and a dash, shown one after the other; white, so it can be tinted
export function glintImg(frame: number): Img {
  const img = newImg(5, 5);
  const px = (x: number, y: number, a: number): void => setPx(img, x, y, rgba(255, 255, 255, a));
  if (frame === 0) {
    px(2, 2, 230);
  } else if (frame === 1) {
    px(2, 2, 255);
    px(1, 2, 150);
    px(3, 2, 150);
    px(2, 1, 150);
    px(2, 3, 150);
  } else {
    px(1, 2, 190);
    px(2, 2, 230);
    px(3, 2, 190);
  }
  return img;
}

export const RING_FRAMES = 6;
const RING_W = 36;
const RING_H = 18;
const RING_AX = RING_W / 2;
const RING_AY = RING_H / 2;

// one frame of a ring spreading on the water: a flat ellipse that grows and fades; its center is the center of the image
export function ringImg(i: number): Img {
  const img = newImg(RING_W, RING_H);
  const r = 3 + i * 2.6;
  const a = Math.round(210 * Math.pow(1 - i / RING_FRAMES, 1.3)) + 20;
  const steps = Math.ceil(r * 7);
  for (let k = 0; k < steps; k++) {
    const ang = (k / steps) * Math.PI * 2;
    const x = Math.round(RING_AX + Math.cos(ang) * r);
    const y = Math.round(RING_AY + Math.sin(ang) * r * 0.45);
    // the far side of the ring is a little fainter
    const side = ang > Math.PI ? 0.75 : 1;
    setPx(img, x, y, rgba(236, 248, 255, Math.round(a * side)));
  }
  return img;
}

export const WAKE_PHASES = 3;
export const WAKE_W = 30;
export const WAKE_H = 30;
export const WAKE_AX = 28;
export const WAKE_AY = 14;

// the V of foam behind a moving ship. Sideways: the tip is at (WAKE_AX, WAKE_AY) and the arms trail to the left.
// Vertical: the tip is at (WAKE_AY, WAKE_AX) and the arms trail upward.
export function wakeImg(vertical: boolean, phase: number): Img {
  const img = newImg(WAKE_W, WAKE_H);
  for (let t = 1; t < 26; t++) {
    if ((t + phase * 2) % 5 >= 3) continue;
    const a = Math.round(230 * (1 - t / 27));
    const spread = Math.round(t * (vertical ? 0.4 : 0.3));
    for (const sgn of [-1, 1]) {
      const x = vertical ? WAKE_AY + sgn * spread : WAKE_AX - t;
      const y = vertical ? WAKE_AX - t : WAKE_AY + sgn * spread;
      setPx(img, x, y, rgba(236, 248, 255, a));
    }
  }
  return img;
}
