import { newImg, setPx, outlineImg } from './img';
import type { Sprite } from './img';
import { ramp, hexc } from './color';
import { setSway } from './sway';

// Small ground plants that sway in the wind: flowers and tufts of grass. Each is drawn from its foot upward.
export const PLANT_KINDS = 10;

const BLADE_GREEN = ramp(['#2f6a2a', '#4a8a36', '#69a94a', '#8ccb5a']);
const BLADE_GOLD = ramp(['#8a6a1e', '#b08a2c', '#d4ae48', '#ecd072']);
const BLADE_BROWN = ramp(['#6a3c1e', '#8a5426', '#aa7034', '#c8903e']);
const BLADE_JUNGLE = ramp(['#0e4a24', '#176a2e', '#22883a', '#36a64a']);
const STEM = hexc('#3f7a2e');
const LEAF = hexc('#5fa03a');

const HEADS: number[][] = [
  [hexc('#ffe45a'), hexc('#fff6b8')],
  [hexc('#f27aa6'), hexc('#ffd0e0')],
  [hexc('#ffffff'), hexc('#ffe45a')],
  [hexc('#ff9a3a'), hexc('#ffd28a')],
  [],
  [],
  [],
  [],
  [hexc('#8ab4ff'), hexc('#ffffff')],
  [hexc('#e0453a'), hexc('#ff9a8a')],
];

const cache: Record<string, Sprite> = {};

function flower(kind: number, variant: number): Sprite {
  const img = newImg(9, 11);
  const x = 4;
  const h = 6 + variant;
  for (let y = 10; y > 10 - h; y--) setPx(img, x, y, STEM);
  setPx(img, x - 1, 8, LEAF);
  setPx(img, x + 1, 7, LEAF);
  const top = 10 - h;
  const head = HEADS[kind];
  setPx(img, x, top, head[1]);
  setPx(img, x - 1, top, head[0]);
  setPx(img, x + 1, top, head[0]);
  setPx(img, x, top - 1, head[0]);
  setPx(img, x, top + 1, head[0]);
  outlineImg(img, 0.5);
  return setSway({ img, ax: x, ay: 10 }, 1, false);
}

function tuft(kind: number, variant: number): Sprite {
  const pal = kind === 4 ? BLADE_GREEN : kind === 5 ? BLADE_GOLD : kind === 6 ? BLADE_BROWN : BLADE_JUNGLE;
  const img = newImg(11, 10);
  const blades = [
    [5, 9, 5, 1 + variant],
    [4, 9, 2, 3],
    [6, 9, 8, 3 + variant],
    [3, 9, 1, 5],
    [7, 9, 9, 5],
  ];
  for (let b = 0; b < blades.length; b++) {
    const [x0, y0, x1, y1] = blades[b];
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t);
      setPx(img, x, y, pal[Math.min(3, Math.floor(t * 3) + (b % 2))]);
    }
  }
  if (kind === 7) {
    setPx(img, 5, 1 + variant, hexc('#e0453a'));
    setPx(img, 4, 2 + variant, hexc('#ff9a8a'));
  }
  outlineImg(img, 0.5);
  return setSway({ img, ax: 5, ay: 9 }, 1, false);
}

export function plantSprite(kind: number, variant: number): Sprite {
  const k = ((kind % PLANT_KINDS) + PLANT_KINDS) % PLANT_KINDS;
  const v = variant & 1;
  const key = k + '_' + v;
  let s = cache[key];
  if (!s) {
    s = HEADS[k].length > 0 ? flower(k, v) : tuft(k, v);
    cache[key] = s;
  }
  return s;
}
