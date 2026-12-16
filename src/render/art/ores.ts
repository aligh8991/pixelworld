import { R } from '../../shared/constants';
import { newImg, setPx, outlineImg } from './img';
import type { Sprite } from './img';
import { hexc } from './color';

// A grey boulder with veins of ore in it: orange copper with a green tarnish, shining gold, and blue or pink crystals.
// The sprite stands on its bottom middle, like the other boulders on the map.
const W = 16;
const H = 15;

const ROCK_LIGHT = hexc('#b4b1c0');
const ROCK = hexc('#8f8c9a');
const ROCK_DARK = hexc('#615e6e');

interface Palette {
  main: number;
  light: number;
  dark: number;
}

function palette(kind: number, variant: number): Palette {
  if (kind === R.COPPER) return { main: hexc('#d98a4a'), light: variant === 1 ? hexc('#7fd6b8') : hexc('#f2b478'), dark: hexc('#9a5a2a') };
  if (kind === R.GOLD) return { main: hexc('#ffd23a'), light: hexc('#fff4a8'), dark: hexc('#c4901a') };
  if (variant === 1) return { main: hexc('#ff6fb0'), light: hexc('#ffd0e6'), dark: hexc('#b02a70') };
  return { main: hexc('#46d2ff'), light: hexc('#c9f4ff'), dark: hexc('#1f8fc0') };
}

// where the ore sits on the boulder, for each of the three variants
const SPOTS: number[][][] = [
  [[4, 8], [8, 6], [10, 10], [6, 11]],
  [[5, 6], [9, 9], [11, 7], [7, 11]],
  [[6, 7], [10, 6], [5, 10], [9, 11]],
];

export function oreSprite(kind: number, variant: number): Sprite {
  const img = newImg(W, H);
  const v = ((variant % 3) + 3) % 3;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - 7.5 + (v - 1) * 0.4) / 6.2;
      const dy = (y - 8.8) / 4.8;
      if (dx * dx + dy * dy > 1) continue;
      const s = dx + dy;
      setPx(img, x, y, s < -0.5 ? ROCK_LIGHT : s > 0.6 ? ROCK_DARK : ROCK);
    }
  }
  const pal = palette(kind, v);
  for (const [sx, sy] of SPOTS[v]) {
    if (kind === R.GEMS) {
      // a small crystal pointing up
      setPx(img, sx, sy - 2, pal.light);
      setPx(img, sx, sy - 1, pal.main);
      setPx(img, sx + 1, sy - 1, pal.main);
      setPx(img, sx - 1, sy, pal.main);
      setPx(img, sx, sy, pal.light);
      setPx(img, sx + 1, sy, pal.dark);
      setPx(img, sx - 1, sy + 1, pal.dark);
      setPx(img, sx, sy + 1, pal.dark);
      setPx(img, sx + 1, sy + 1, pal.dark);
    } else {
      setPx(img, sx, sy, pal.light);
      setPx(img, sx + 1, sy, pal.main);
      setPx(img, sx, sy + 1, pal.main);
      setPx(img, sx + 1, sy + 1, pal.dark);
    }
  }
  outlineImg(img, 0.55);
  return { img, ax: 8, ay: 13 };
}
