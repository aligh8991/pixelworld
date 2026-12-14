import type { Img, Sprite } from './img';
import { blit, newImg } from './img';

export function imgToCanvas(img: Img): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.w;
  c.height = img.h;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const data = new Uint8ClampedArray(img.px.slice().buffer);
  ctx.putImageData(new ImageData(data, img.w, img.h), 0, 0);
  return c;
}

// square icon with a background swatch and a centered sprite sitting near the bottom
export function spriteIcon(sprite: Sprite, back: Uint32Array | null, size: number): HTMLCanvasElement {
  const img = newImg(size, size);
  if (back) img.px.set(back);
  const x = Math.floor((size - sprite.img.w) / 2);
  const y = size - sprite.img.h - 1;
  blit(img, sprite.img, x, y);
  return imgToCanvas(img);
}
