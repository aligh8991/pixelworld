import { describe, it, expect } from 'vitest';
import { reflectionImg, REFLECT_PAD, REFLECT_PHASES, glintImg, GLINT_FRAMES, ringImg, RING_FRAMES, wakeImg, WAKE_PHASES } from '../src/render/art/water';
import { palmSprite, jungleTreeSprite } from '../src/render/art/trees';
import { ca, cb, cr } from '../src/render/art/color';
import type { Img } from '../src/render/art/img';

function count(img: Img): number {
  let n = 0;
  for (let i = 0; i < img.px.length; i++) if (img.px[i] !== 0) n++;
  return n;
}

function diff(a: Img, b: Img): number {
  let d = 0;
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) d++;
  return d;
}

describe('water effects', () => {
  it('mirrors a tree below its foot, bluer and fading out, and ripples from phase to phase', () => {
    const tree = palmSprite(0);
    const a = reflectionImg(tree, 0);
    expect(a.w).toBe(tree.img.w + REFLECT_PAD * 2);
    expect(count(a)).toBeGreaterThan(30);
    let upperA = 0;
    let upperN = 0;
    let lowerA = 0;
    let lowerN = 0;
    let blue = 0;
    let all = 0;
    for (let y = 0; y < a.h; y++) {
      for (let x = 0; x < a.w; x++) {
        const c = a.px[y * a.w + x];
        if (c === 0) continue;
        // a palm is wide at the top, so its reflection has more pixels at the bottom: compare the average opacity
        if (y < a.h / 2) {
          upperA += ca(c);
          upperN++;
        } else {
          lowerA += ca(c);
          lowerN++;
        }
        all++;
        if (cb(c) > cr(c)) blue++;
      }
    }
    expect(upperN).toBeGreaterThan(0);
    expect(lowerN).toBeGreaterThan(0);
    expect(upperA / upperN).toBeGreaterThan(lowerA / lowerN);
    expect(blue / all).toBeGreaterThan(0.4);
    for (let p = 1; p < REFLECT_PHASES; p++) expect(diff(a, reflectionImg(tree, p))).toBeGreaterThan(10);
    expect(count(reflectionImg(jungleTreeSprite(0), 1))).toBeGreaterThan(30);
  });

  it('draws glints, growing and fading rings, and wakes that trail behind the tip', () => {
    for (let f = 0; f < GLINT_FRAMES; f++) expect(count(glintImg(f))).toBeGreaterThan(0);
    let last = 999;
    for (let i = 0; i < RING_FRAMES; i++) {
      const r = ringImg(i);
      expect(count(r)).toBeGreaterThan(8);
      let maxA = 0;
      for (let k = 0; k < r.px.length; k++) maxA = Math.max(maxA, ca(r.px[k]));
      expect(maxA).toBeLessThanOrEqual(last);
      last = maxA;
    }
    for (const vertical of [false, true]) {
      for (let p = 0; p < WAKE_PHASES; p++) expect(count(wakeImg(vertical, p))).toBeGreaterThan(10);
    }
    expect(diff(wakeImg(false, 0), wakeImg(true, 0))).toBeGreaterThan(10);
  });
});
