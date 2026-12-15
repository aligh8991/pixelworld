import { describe, it, expect } from 'vitest';
import { windAt } from '../src/render/wind';
import { swayedImg, setSway, swayOf, SWAY_PAD } from '../src/render/art/sway';
import { plantSprite, PLANT_KINDS } from '../src/render/art/plants';
import { cactusSprite, jungleTreeSprite } from '../src/render/art/trees';
import type { Img, Sprite } from '../src/render/art/img';

function rowSpan(img: Img, y: number): number[] {
  let lo = -1;
  let hi = -1;
  for (let x = 0; x < img.w; x++) {
    if (img.px[y * img.w + x] !== 0) {
      if (lo < 0) lo = x;
      hi = x;
    }
  }
  return [lo, hi];
}

function count(img: Img): number {
  let n = 0;
  for (let i = 0; i < img.px.length; i++) if (img.px[i] !== 0) n++;
  return n;
}

describe('wind', () => {
  it('is a plain formula of place and time, in a sensible range', () => {
    expect(windAt(100, 200, 5000)).toBe(windAt(100, 200, 5000));
    let lo = 9;
    let hi = -9;
    for (let i = 0; i < 4000; i++) {
      const w = windAt((i * 37) % 3000, (i * 91) % 3000, i * 53);
      lo = Math.min(lo, w);
      hi = Math.max(hi, w);
    }
    expect(lo).toBeGreaterThan(-0.6);
    expect(hi).toBeLessThan(1.6);
    expect(hi).toBeGreaterThan(0.9);
  });

  it('blows in gusts that travel, and keeps neighbours out of step', () => {
    const seen = new Set<number>();
    for (let t = 0; t < 60000; t += 700) seen.add(Math.round(windAt(500, 500, t) * 4));
    expect(seen.size).toBeGreaterThan(5);
    let differ = 0;
    for (let i = 0; i < 100; i++) if (Math.round(windAt(i * 16, 300, 12345) * 4) !== Math.round(windAt(i * 16 + 16, 300, 12345) * 4)) differ++;
    expect(differ).toBeGreaterThan(20);
  });
});

describe('sway frames', () => {
  it('keeps a crown moving as one block above a still trunk', () => {
    const tree = jungleTreeSprite(0);
    setSway(tree, 2, true);
    const still = swayedImg(tree, 0);
    const bent = swayedImg(tree, 2);
    expect(bent.w).toBe(tree.img.w + SWAY_PAD * 2);
    expect(count(bent)).toBe(count(still));
    for (let y = tree.ay - 6; y < tree.ay; y++) expect(rowSpan(bent, y)).toEqual(rowSpan(still, y));
    const topRow = 12;
    expect(rowSpan(bent, topRow)[0]).toBe(rowSpan(still, topRow)[0] + 2);
    expect(rowSpan(swayedImg(tree, -2), topRow)[0]).toBe(rowSpan(still, topRow)[0] - 2);
  });

  it('leaves the shape alone at zero and keeps stiff plants stiff', () => {
    const cactus = cactusSprite(0);
    setSway(cactus, 0, true);
    expect(swayOf(cactus)).toBe(0);
    const a = swayedImg(cactus, 0);
    expect(count(a)).toBe(count(cactus.img));
  });

  it('bends small plants a little more toward the tip', () => {
    const s = plantSprite(4, 0);
    expect(swayOf(s)).toBe(1);
    const bent = swayedImg(s, 1);
    const still = swayedImg(s, 0);
    expect(count(bent)).toBe(count(still));
    let moved = 0;
    for (let i = 0; i < bent.px.length; i++) if (bent.px[i] !== still.px[i]) moved++;
    expect(moved).toBeGreaterThan(0);
  });
});

describe('ground plants', () => {
  it('draws every kind of flower and tuft inside its canvas', () => {
    for (let k = 0; k < PLANT_KINDS; k++) {
      for (let v = 0; v < 2; v++) {
        const s: Sprite = plantSprite(k, v);
        expect(count(s.img)).toBeGreaterThan(8);
        expect(s.ax).toBeLessThan(s.img.w);
        expect(s.ay).toBeLessThan(s.img.h);
      }
    }
    expect(plantSprite(0, 0)).toBe(plantSprite(0, 2));
  });
});
