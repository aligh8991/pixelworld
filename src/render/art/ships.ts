import { newImg, setPx, fillRect, outlineImg } from './img';
import type { Img } from './img';
import { ramp, pick, bayer, hexc, mix, colorRamp, rgba } from './color';
import { KINGDOM_COLORS, KIND } from '../../shared/constants';

export const SHIP_W = 44;
export const SHIP_H = 36;
export const SHIP_AX = 22;
export const SHIP_AY = 28;

const HULL = [
  ramp(['#4a2f1c', '#6e4626', '#92602f', '#b47c42']),
  ramp(['#a89c7a', '#cfc4a0', '#ece4c8', '#fffaec']),
  ramp(['#1e1618', '#2e2224', '#46342f', '#5e463a']),
  ramp(['#4e4a5e', '#6a667c', '#8884a0', '#a6a2bc']),
];
const SAIL_BASE = [hexc('#f4ecd4'), hexc('#fffaf0'), hexc('#8a2a22'), hexc('#a6a2bc')];
const MAST = ramp(['#4a2f1c', '#6e4626', '#92602f']);
const FOAM = rgba(240, 252, 255, 170);
const FOAM2 = rgba(240, 252, 255, 90);
const WATER_SHADOW = rgba(20, 50, 100, 90);

interface Dim {
  len: number;
  hull: number;
  mast: number;
  sail: number;
  sailH: number;
  beam: number;
}
// by ship: the fishing boat, the trade ship and the transport
const DIM: Dim[] = [
  { len: 20, hull: 6, mast: 9, sail: 7, sailH: 7, beam: 8 },
  { len: 28, hull: 8, mast: 17, sail: 13, sailH: 11, beam: 11 },
  { len: 34, hull: 9, mast: 19, sail: 15, sailH: 12, beam: 13 },
];

function drawSail(img: Img, race: number, kc: number[], x0: number, y0: number, w: number, h: number, frame: number, edgeOn: boolean): void {
  const base = SAIL_BASE[race];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const bulge = Math.round(Math.sin(((j + 0.5) / h) * Math.PI) * (frame ? 2 : 1));
      const x = x0 + i + (edgeOn ? 0 : Math.round((bulge * i) / Math.max(1, w)));
      let c = mix(base, hexc('#2a1f2d'), 0.1 + (i / w) * 0.25 + (j / h) * 0.12);
      if (race === 0 && (j === Math.floor(h / 2) || j === Math.floor(h / 2) + 1)) c = pick(kc, 2 + (i < w / 2 ? 1 : 0));
      if (race === 1 && Math.abs(i - w / 2) + Math.abs(j - h / 2) < 2.5) c = pick(kc, 3);
      if (race === 2 && j > h - 3 && (i + frame) % 3 === 0) continue;
      if (race === 3 && j % 3 === 0) c = mix(c, pick(kc, 1), 0.5);
      if ((i + j) % 4 === 0 && bayer(i, j) > 0.5) c = mix(c, hexc('#2a1f2d'), 0.1);
      setPx(img, x, y0 + j, c);
    }
  }
}

// the picture of a ship; kind is the kind of the unit (a fishing boat, a trade ship or a transport)
export function shipImg(kind: number, race: number, heading: number, frame: number, colorHex: string): Img {
  const d = DIM[Math.max(0, Math.min(2, kind - KIND.FISHBOAT))];
  const img = newImg(SHIP_W, SHIP_H);
  const kc = colorRamp(colorHex);
  const hullPal = HULL[race];
  const cx = 22;
  const waterY = 28;
  const wob = frame ? 1 : 0;
  if (heading === 0) {
    const x0 = cx - Math.floor(d.len / 2);
    const x1 = x0 + d.len - 1;
    for (let x = x0 - 4; x <= x1 + 3; x++) setPx(img, x, waterY + 2, WATER_SHADOW);
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / (d.len - 1);
      const sheer = Math.round(2 * Math.max(0, (t - 0.72) / 0.28)) + Math.round(1.5 * Math.max(0, (0.18 - t) / 0.18));
      const top = waterY - d.hull - sheer + wob * (t > 0.5 ? 0 : 0);
      const bottom = waterY + 1 - Math.round(3 * Math.max(0, Math.abs(t - 0.5) * 2 - 0.35));
      for (let y = top; y <= bottom; y++) {
        const r = (y - top) / Math.max(1, bottom - top);
        let v = 3 - r * 2.6;
        if (y === top) v = 3.4;
        if ((y - top) % 2 === 1 && race !== 1) v -= 0.7;
        if (race === 3 && (x - x0) % 5 === 2 && y === top + 2) v = 3.6;
        if (race === 1 && y === top + 1) v = 3.8;
        setPx(img, x, y, pick(hullPal, Math.round(v + (bayer(x, y) - 0.5) * 0.5)));
      }
      if (kind === KIND.TRANSPORT && (x - x0) % 4 === 1 && x > x0 + 2 && x < x1 - 3) {
        for (let y = top + 1; y < top + 4; y++) setPx(img, x, y, pick(kc, (x - x0) % 8 === 1 ? 2 : 3));
      }
    }
    if (race === 1) {
      for (let k = 0; k < 5; k++) setPx(img, x1 + 1 + (k > 2 ? 1 : 0), waterY - d.hull - 2 - k, pick(hullPal, 3));
      setPx(img, x1 + 2, waterY - d.hull - 7, pick(hullPal, 3));
    } else if (race === 2) {
      for (const k of [0, 1, 2]) setPx(img, x1 + 1 + k, waterY - d.hull + k * 2 - 1, pick(hullPal, 0));
      setPx(img, x1 + 2, waterY - d.hull - 3, pick(hullPal, 1));
    } else {
      setPx(img, x1 + 1, waterY - d.hull - 2, pick(hullPal, 2));
      setPx(img, x1 + 1, waterY - d.hull - 1, pick(hullPal, 2));
    }
    const mx = cx - Math.floor(d.len * 0.08);
    const deck = waterY - d.hull;
    for (let y = deck - d.mast; y < deck; y++) setPx(img, mx, y, pick(MAST, 1));
    drawSail(img, race, kc, mx + 1, deck - d.mast + 1, d.sail, d.sailH, frame, false);
    if (kind === KIND.TRANSPORT) {
      const mx2 = cx + Math.floor(d.len * 0.22);
      for (let y = deck - d.mast + 4; y < deck; y++) setPx(img, mx2, y, pick(MAST, 1));
      drawSail(img, race, kc, mx2 + 1, deck - d.mast + 5, 8, 8, frame, false);
    }
    if (kind === KIND.TRADESHIP) {
      fillRect(img, x0 + 3, deck - 2, 3, 3, pick(HULL[0], 2));
      fillRect(img, x0 + 7, deck - 2, 3, 3, pick(HULL[0], 1));
    }
    setPx(img, mx, deck - d.mast - 1, pick(kc, 3));
    setPx(img, mx - 1, deck - d.mast - 1, pick(kc, 2));
    setPx(img, mx - 2, deck - d.mast - 1 + wob, pick(kc, 2));
    for (let k = 0; k < 7; k++) setPx(img, x0 - 1 - k, waterY + 1 + (k % 2), (k + frame) % 2 ? FOAM : FOAM2);
    outlineImg(img, 0.34);
  } else {
    const down = heading === 2;
    const half = Math.floor(d.beam / 2);
    const hullTop = waterY - 6;
    for (let x = cx - half - 3; x <= cx + half + 3; x++) setPx(img, x, waterY + 2, WATER_SHADOW);
    for (let y = hullTop; y <= waterY + 1; y++) {
      const t = (y - hullTop) / 7;
      const w = Math.round(half * Math.sqrt(1 - Math.pow(Math.abs(t - 0.45) * 1.4, 2)));
      for (let x = cx - w; x <= cx + w; x++) {
        const v = 3 - t * 2 - (x > cx ? 0.5 : 0) + (y === hullTop ? 0.6 : 0);
        setPx(img, x, y, pick(hullPal, Math.round(v + (bayer(x, y) - 0.5) * 0.5)));
      }
    }
    if (down) {
      for (let k = 0; k < 3; k++) setPx(img, cx, waterY + 2 + k - 1, pick(hullPal, race === 2 ? 0 : 2));
      if (race === 1) for (let k = 0; k < 4; k++) setPx(img, cx, hullTop - k, pick(hullPal, 3));
    }
    const mTop = hullTop - d.mast + 2;
    for (let y = mTop; y < hullTop; y++) setPx(img, cx, y, pick(MAST, 1));
    const sw = Math.max(5, Math.floor(d.sail * 0.9));
    drawSail(img, race, kc, cx - Math.floor(sw / 2), mTop + 1, sw, d.sailH, frame, true);
    setPx(img, cx, mTop - 1, pick(kc, 3));
    setPx(img, cx + 1, mTop - 1 + wob, pick(kc, 2));
    for (let k = 0; k < 5; k++) {
      setPx(img, cx - 1, down ? hullTop - 2 - k : waterY + 3 + k, (k + frame) % 2 ? FOAM : FOAM2);
      setPx(img, cx + 1, down ? hullTop - 2 - k : waterY + 3 + k, (k + frame) % 2 ? FOAM2 : FOAM);
    }
    outlineImg(img, 0.34);
  }
  return img;
}

export function kingdomHex(color: number): string {
  return color < KINGDOM_COLORS.length ? KINGDOM_COLORS[color] : '#d8d8c4';
}
