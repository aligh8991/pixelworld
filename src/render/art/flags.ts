import { newImg, setPx, outlineImg } from './img';
import type { Img } from './img';
import { pick, colorRamp } from './color';

// The cloth of the kingdom flags. The poles are part of the building art; the cloth is drawn separately,
// a few frames at a time, so it can wave in the wind. Every cloth image has FLAG_PAD empty pixels around it,
// and its top-left pixel (next to the top of the pole) sits at (FLAG_PAD, FLAG_PAD).
export const FLAG_PAD = 3;
export const FLAG_LEVELS = 4;
export const FLAG_PHASES = 4;

interface Cloth {
  w: number;
  h: number;
  taper: number;
  shade: number;
  freq: number;
}

// 0: the flag on top of the keep, 1: banners on the town hall, barracks and archer towers, 2: the small flag on stone gates
export const FLAG_KINDS: Cloth[] = [
  { w: 9, h: 6, taper: 4, shade: 4, freq: 0.8 },
  { w: 6, h: 4, taper: 3, shade: 3, freq: 0.9 },
  { w: 5, h: 3, taper: 99, shade: 3, freq: 0.9 },
];

// how far the cloth ripples from calm to a hard gust
const AMP = [0.35, 0.8, 1.3, 1.8];

// the cloth tapers toward its tip and gets darker there; the ripple travels along it, and the end next to the pole barely moves
export function flagImg(kind: number, color: string, level: number, phase: number): Img {
  const k = FLAG_KINDS[kind];
  const kc = colorRamp(color);
  const img = newImg(k.w + FLAG_PAD * 2, k.h + FLAG_PAD * 2);
  const amp = AMP[Math.max(0, Math.min(FLAG_LEVELS - 1, level))];
  const ph = ((phase % FLAG_PHASES) / FLAG_PHASES) * Math.PI * 2;
  for (let i = 0; i < k.w; i++) {
    const wave = Math.round(Math.sin(i * k.freq - ph) * amp * (0.35 + (0.65 * i) / (k.w - 1)));
    const rows = Math.max(1, k.h - Math.floor(i / k.taper));
    const c = pick(kc, 3 - Math.floor(i / k.shade));
    for (let j = 0; j < rows; j++) setPx(img, FLAG_PAD + i, FLAG_PAD + j + wave, c);
  }
  outlineImg(img, 0.35);
  // the pole stands in the column to the left of the cloth: leave it alone
  for (let y = 0; y < img.h; y++) img.px[y * img.w + FLAG_PAD - 1] = 0;
  return img;
}
