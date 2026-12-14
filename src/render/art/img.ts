import { ca, cr, cg, cb, rgba, shadowTint } from './color';

export interface Img {
  w: number;
  h: number;
  px: Uint32Array;
}

export interface Sprite {
  img: Img;
  ax: number;
  ay: number;
}

export function newImg(w: number, h: number): Img {
  return { w, h, px: new Uint32Array(w * h) };
}

export function setPx(img: Img, x: number, y: number, c: number): void {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  img.px[y * img.w + x] = c;
}

export function getPx(img: Img, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return 0;
  return img.px[y * img.w + x];
}

export function fillRect(img: Img, x: number, y: number, w: number, h: number, c: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) setPx(img, x + i, y + j, c);
}

export function blendPx(dst: number, src: number): number {
  const a = ca(src);
  if (a === 255) return src;
  if (a === 0) return dst;
  const da = ca(dst);
  if (da === 0) return src;
  const t = a / 255;
  return rgba(
    Math.round(cr(dst) + (cr(src) - cr(dst)) * t),
    Math.round(cg(dst) + (cg(src) - cg(dst)) * t),
    Math.round(cb(dst) + (cb(src) - cb(dst)) * t),
    255,
  );
}

export function blit(dst: Img, src: Img, dx: number, dy: number): void {
  for (let y = 0; y < src.h; y++) {
    const yy = y + dy;
    if (yy < 0 || yy >= dst.h) continue;
    for (let x = 0; x < src.w; x++) {
      const xx = x + dx;
      if (xx < 0 || xx >= dst.w) continue;
      const s = src.px[y * src.w + x];
      if (s === 0) continue;
      const i = yy * dst.w + xx;
      dst.px[i] = ca(s) === 255 ? s : blendPx(dst.px[i], s);
    }
  }
}

// soft ground shadow ellipse (semi-transparent)
export function shadowEllipse(img: Img, cx: number, cy: number, rx: number, ry: number, alpha: number): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (getPx(img, x, y) === 0) setPx(img, x, y, rgba(30, 20, 40, alpha));
    }
  }
}

// outer outline: transparent pixels touching an opaque pixel take a darker tint of it
export function outlineImg(img: Img, f: number): void {
  const add: number[] = [];
  const col: number[] = [];
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const here = img.px[y * img.w + x];
      if (here !== 0 && ca(here) === 255) continue;
      let best = 0;
      const n = [getPx(img, x - 1, y), getPx(img, x + 1, y), getPx(img, x, y - 1), getPx(img, x, y + 1)];
      for (const c of n) {
        if (c !== 0 && ca(c) === 255) {
          best = c;
          break;
        }
      }
      if (best !== 0) {
        add.push(y * img.w + x);
        col.push(shadowTint(best, f));
      }
    }
  }
  for (let i = 0; i < add.length; i++) img.px[add[i]] = col[i];
}
