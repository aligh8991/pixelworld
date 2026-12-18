import { newImg, setPx, fillRect, outlineImg, shadowEllipse } from './img';
import type { Img, Sprite } from './img';
import { ramp, pick, bayer, hash01, hexc, mix, dark, colorRamp, WHITE } from './color';

// Procedural building kit: every building is built from a wall material, a roof material
// and a few details, and each of the four races has its own materials and shapes.
// Races: 0 human, 1 elf, 2 orc, 3 dwarf.

interface Mat {
  ramp: number[];
  pattern: string;
}

const WALL_MATS: Mat[] = [
  { ramp: ramp(['#5a3a22', '#7a5230', '#9a6a3a', '#b88650', '#d4a468']), pattern: 'plank' },
  { ramp: ramp(['#8c7a54', '#b0a070', '#cfc090', '#e4d8ac', '#f4ecc8']), pattern: 'smooth' },
  { ramp: ramp(['#241812', '#38261c', '#4e362a', '#68503e', '#826650']), pattern: 'hide' },
  { ramp: ramp(['#4a465a', '#68647a', '#86829a', '#a6a2b8', '#c8c4d8']), pattern: 'stone' },
];
const STONE_MAT: Mat = { ramp: ramp(['#4a465a', '#68647a', '#86829a', '#a6a2b8', '#c8c4d8']), pattern: 'stone' };
const WOOD_MAT: Mat = { ramp: ramp(['#4a2f1c', '#6e4626', '#92602f', '#b47c42', '#d09a5a']), pattern: 'plank' };
const THATCH = ramp(['#7a5a1c', '#a08030', '#c8a040', '#e0bc58', '#f2d878']);
const SLATE = ramp(['#3e4658', '#566078', '#707a94', '#8c96b0', '#aab4cc']);
const IRON = ramp(['#2c2c38', '#44445a', '#62627c', '#8a8aa6', '#b4b4cc']);
const WOOD = ramp(['#4a2f1c', '#6e4626', '#92602f', '#b47c42', '#d09a5a']);
const GREEN = hexc('#4f9d3a');
const BONE = hexc('#f0e8cc');
const FIRE = ramp(['#7a1f10', '#e8541c', '#ff9a22', '#ffe45a']);
const GLASS = hexc('#9fd3ee');
const DOOR = ramp(['#2e1c12', '#4e3020', '#6e4630']);

function roofRamp(race: number, color: string, tier: number): number[] {
  const kc = colorRamp(color);
  if (race === 0) return tier <= 1 ? THATCH : kc;
  if (race === 1) return kc.map((c) => mix(c, GREEN, 0.45));
  if (race === 2) return kc.map((c) => mix(dark(c, 0.62), hexc('#2a1c18'), 0.35));
  return SLATE;
}

function wallFill(img: Img, x0: number, y0: number, w: number, h: number, mat: Mat, seed: number): void {
  const r = mat.ramp;
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const lx = x - x0;
      const ly = y - y0;
      let v = 2;
      if (lx === 0) v += 1;
      if (lx === w - 1) v -= 1;
      if (ly >= h - 2) v -= 1;
      if (mat.pattern === 'plank' && ly % 3 === 2) v -= 1;
      else if (mat.pattern === 'stone' && (ly % 4 === 3 || (lx + Math.floor(ly / 4) * 3) % 6 === 0)) v -= 1;
      else if (mat.pattern === 'hide') {
        if (hash01(x + seed, y) < 0.18) v -= 1;
        else if (hash01(x, y + seed) > 0.92) v += 1;
        if (ly % 5 === 4) v -= 1;
      } else if (mat.pattern === 'smooth' && lx % 6 === 3) v -= 0.6;
      v += (bayer(x, y) - 0.5) * 0.4;
      setPx(img, x, y, pick(r, Math.round(v)));
    }
  }
}

function gable(img: Img, cx: number, topY: number, eaveY: number, half: number, rr: number[], race: number, thatch: boolean): void {
  for (let y = topY; y <= eaveY; y++) {
    const t = (y - topY) / Math.max(1, eaveY - topY);
    const prof = race === 1 ? Math.sqrt(t) : t;
    const hw = 1 + prof * (half - 1);
    const band = Math.floor((y - topY) / 3);
    for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) {
      const side = x < cx ? 1 : 0;
      let v = (side ? 3.1 : 1.5) + (1 - t) * 0.5 + (bayer(x, y) - 0.5) * 0.6;
      if (thatch) {
        if (hash01(x, y) < 0.25) v -= 0.9;
        if ((x + band) % 3 === 0) v -= 0.4;
      } else if ((x + (band % 2) * 2) % 4 === 0) v -= 0.9;
      if (y === eaveY) v -= 1.4;
      setPx(img, x, y, pick(rr, Math.round(v)));
    }
  }
  setPx(img, cx - 1, topY, rr[4]);
  setPx(img, cx, topY, rr[4]);
  if (race === 2) {
    for (const dx of [-1, 0, 1]) setPx(img, cx + dx * 4, topY - 1 - (dx === 0 ? 1 : 0), hexc('#3a2a24'));
    setPx(img, cx - half + 2, eaveY - 1, BONE);
    setPx(img, cx + half - 3, eaveY - 1, BONE);
  }
  if (race === 1) for (const p of [[-1, -1], [0, -2], [1, -1], [-2, 0]]) setPx(img, cx + p[0], topY + p[1], hexc('#79c34f'));
}

function arch(img: Img, x: number, y: number, w: number, h: number, round: boolean): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (round && j === 0 && (i === 0 || i === w - 1)) continue;
      setPx(img, x + i, y + j, j === 0 ? DOOR[0] : i === 0 ? DOOR[2] : DOOR[1]);
    }
  }
  setPx(img, x + w - 2, y + Math.floor(h / 2), hexc('#e8c050'));
}

function windowAt(img: Img, x: number, y: number, mat: Mat): void {
  fillRect(img, x - 1, y - 1, 4, 4, mat.ramp[0]);
  fillRect(img, x, y, 2, 2, GLASS);
  setPx(img, x, y, hexc('#e8f6ff'));
}

// only the pole: the kingdom cloth is drawn by the renderer, so it can wave in the wind (see art/flags.ts)
function flag(img: Img, x: number, y: number, h: number): void {
  for (let k = 0; k < h; k++) setPx(img, x, y - k, WOOD[1]);
}

function chimney(img: Img, x: number, y: number, h: number, race: number): void {
  const mat = race === 2 ? WOOD : STONE_MAT.ramp;
  fillRect(img, x, y, 3, h, mat[2]);
  fillRect(img, x, y, 1, h, mat[3]);
  fillRect(img, x + 2, y, 1, h, mat[1]);
  fillRect(img, x - 1, y - 1, 5, 2, mat[3]);
}

interface House {
  w: number;
  wallH: number;
  roofH: number;
  floors: number;
  mat: Mat;
  upper?: Mat;
  windows: number;
  chimney: boolean;
  tier: number;
  extra: string;
}

function houseSprite(race: number, color: string, o: House): Sprite {
  const W = o.w + 12;
  const H = o.wallH + o.roofH + 14;
  const img = newImg(W, H);
  const cx = Math.floor(W / 2);
  const base = H - 5;
  const x0 = cx - Math.floor(o.w / 2);
  const wallTop = base - o.wallH;
  const rr = roofRamp(race, color, o.tier);
  const kc = colorRamp(color);
  if (o.floors === 2) {
    const split = wallTop + Math.floor(o.wallH * 0.42);
    wallFill(img, x0, wallTop, o.w, split - wallTop, o.upper || WOOD_MAT, 3);
    wallFill(img, x0, split, o.w, base - split + 1, o.mat, 5);
    fillRect(img, x0 - 1, split - 1, o.w + 2, 1, o.mat.ramp[0]);
    for (let k = 0; k < o.windows; k++) windowAt(img, x0 + 3 + Math.floor((k * (o.w - 7)) / Math.max(1, o.windows - 1)), wallTop + 3, o.upper || WOOD_MAT);
  } else {
    wallFill(img, x0, wallTop, o.w, o.wallH + 1, o.mat, 3);
    for (let k = 0; k < o.windows; k++) {
      const wx = o.windows === 1 ? x0 + 3 : x0 + 3 + Math.floor((k * (o.w - 9)) / Math.max(1, o.windows - 1));
      if (o.w > 14) windowAt(img, k === 0 ? wx : wx + (o.w > 18 ? 1 : 0), wallTop + 3, o.mat);
    }
  }
  const dw = o.tier >= 3 ? 5 : 4;
  arch(img, cx - Math.floor(dw / 2) + (o.windows === 1 ? 2 : 0), base - (o.tier >= 3 ? 8 : 6), dw, o.tier >= 3 ? 9 : 7, race === 1 || race === 3);
  if (race === 3) {
    fillRect(img, x0, wallTop + Math.floor(o.wallH / 2), o.w, 1, IRON[2]);
    for (let x = x0 + 2; x < x0 + o.w - 1; x += 5) setPx(img, x, wallTop + Math.floor(o.wallH / 2), IRON[4]);
  }
  if (race === 1) for (let x = x0 + 1; x < x0 + o.w - 1; x += 3) setPx(img, x, base - (hash01(x, 7) > 0.5 ? 1 : 2), hexc('#5fae3c'));
  if (race === 2) {
    setPx(img, cx - 1, wallTop + 2, BONE);
    setPx(img, cx + 1, wallTop + 2, BONE);
    setPx(img, cx, wallTop + 3, BONE);
  }
  const eave = wallTop + 1;
  gable(img, cx, eave - o.roofH, eave, Math.floor(o.w / 2) + 3, rr, race, race === 0 && o.tier <= 1);
  if (race === 3) {
    fillRect(img, cx - 2, eave - o.roofH, 4, 1, kc[3]);
    // dwarf roofs are slate, so their kingdom shows in a colored trim along the eave
    for (let x = x0 - 2; x < x0 + o.w + 2; x++) setPx(img, x, eave, kc[2]);
  }
  if (o.chimney && race !== 1 && race !== 2) chimney(img, cx + Math.floor(o.w / 4), eave - o.roofH + 2, Math.floor(o.roofH * 0.7), race);
  if (o.extra === 'banner') flag(img, x0 - 2, base, o.wallH + o.roofH - 2);
  if (o.extra === 'sign') {
    fillRect(img, x0 + o.w, wallTop + 4, 1, 4, WOOD[1]);
    fillRect(img, x0 + o.w + 1, wallTop + 4, 5, 4, WOOD[3]);
    fillRect(img, x0 + o.w + 2, wallTop + 5, 3, 2, WHITE);
    setPx(img, x0 + o.w + 3, wallTop + 6, FIRE[1]);
  }
  if (o.extra === 'steps') for (let k = 0; k < 3; k++) fillRect(img, cx - 4 - k, base + 1 + k - 1, 8 + k * 2, 1, STONE_MAT.ramp[3 - k]);
  if (o.extra === 'tower') {
    const tx = x0 + o.w - 1;
    wallFill(img, tx, wallTop - 8, 8, o.wallH + 9, o.mat, 11);
    gable(img, tx + 4, wallTop - 17, wallTop - 7, 6, rr, race, false);
  }
  outlineImg(img, 0.35);
  shadowEllipse(img, cx + 3, base + 1, o.w / 2 + 4, 2.4, 60);
  return { img, ax: cx, ay: base };
}

function tent(race: number, color: string): Sprite {
  const W = 26;
  const H = 26;
  const img = newImg(W, H);
  const cx = 13;
  const base = 22;
  const rr = race === 0 ? colorRamp(color) : race === 1 ? colorRamp(color).map((c) => mix(c, GREEN, 0.4)) : race === 2 ? [hexc('#4a3426'), hexc('#6a4e38'), hexc('#8a6a4a'), hexc('#a8886a'), hexc('#c4a888')] : colorRamp(color).map((c) => mix(c, hexc('#6a667c'), 0.3));
  for (let y = 4; y <= base; y++) {
    const t = (y - 4) / (base - 4);
    const hw = 1 + t * 10;
    for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) {
      let v = (x < cx ? 3 : 1.2) + (1 - t) * 0.4 + (bayer(x, y) - 0.5) * 0.5;
      if ((x + y) % 7 === 0) v -= 0.8;
      if (race === 0 && Math.abs(x - cx) < 1 && y > 12) v = -1;
      setPx(img, x, y, pick(rr, Math.round(v)));
    }
  }
  for (let y = 15; y <= base; y++) {
    const hw = Math.floor((y - 14) / 3) + 1;
    for (let x = cx - hw; x <= cx + hw; x++) setPx(img, x, y, DOOR[x === cx - hw ? 1 : 0]);
  }
  for (let k = 0; k < 4; k++) setPx(img, cx, 2 + k, WOOD[1 + (k % 2)]);
  if (race === 2) {
    setPx(img, cx - 6, 14, BONE);
    setPx(img, cx + 6, 14, BONE);
    setPx(img, cx, 1, BONE);
  }
  if (race === 3) for (const dx of [-11, -8, 8, 11]) fillRect(img, cx + dx, base - 1, 2, 2, STONE_MAT.ramp[2]);
  if (race === 1) for (const dx of [-9, 9]) setPx(img, cx + dx, base - 1, hexc('#79c34f'));
  outlineImg(img, 0.35);
  shadowEllipse(img, cx + 3, base + 1, 12, 2.4, 60);
  return { img, ax: cx, ay: base };
}

function towerSprite(race: number, color: string, w: number, h: number, stone: boolean, roof: boolean): Sprite {
  const tmat: Mat = race === 1 ? WALL_MATS[1] : race === 2 ? WALL_MATS[2] : race === 3 || stone ? STONE_MAT : WALL_MATS[0];
  const W = w + 12;
  const H = h + 18;
  const img = newImg(W, H);
  const cx = Math.floor(W / 2);
  const base = H - 4;
  const x0 = cx - Math.floor(w / 2);
  const mat = stone ? tmat : race === 3 ? STONE_MAT : WALL_MATS[race];
  const kc = colorRamp(color);
  wallFill(img, x0, base - h, w, h + 1, mat, 7);
  if (race === 3) for (const yy of [base - h + 6, base - 8]) fillRect(img, x0, yy, w, 1, IRON[2]);
  if (race === 1) for (let yy = base - 4; yy > base - h; yy -= 7) setPx(img, x0 + 1 + (yy % 3), yy, hexc('#5fae3c'));
  for (let y = base - h + 5; y < base - 3; y += 9) fillRect(img, cx, y, 1, 3, mat.ramp[0]);
  if (roof) {
    gable(img, cx, base - h - 11, base - h + 1, Math.floor(w / 2) + 3, roofRamp(race, color, 3), race, false);
  } else {
    fillRect(img, x0 - 1, base - h - 2, w + 2, 3, mat.ramp[3]);
    for (let x = x0 - 1; x < x0 + w + 1; x += 4) fillRect(img, x, base - h - 5, 2, 3, mat.ramp[3]);
    flag(img, cx, base - h - 5, 7);
    if (race === 2) for (let x = x0; x < x0 + w; x += 4) fillRect(img, x, base - h - 8, 1, 3, hexc('#3a2a24'));
    if (race === 1) for (const dx of [-5, -1, 3, 6]) setPx(img, cx + dx, base - h - 6, hexc('#79c34f'));
    if (race === 3) fillRect(img, x0 - 1, base - h - 2, w + 2, 1, kc[3]);
    if (race === 0) {
      fillRect(img, x0 - 2, base - h + 1, w + 4, 2, WOOD[2]);
      for (let x = x0 - 2; x < x0 + w + 2; x += 3) setPx(img, x, base - h + 3, WOOD[0]);
    }
  }
  arch(img, cx - 2, base - 7, 4, 8, race !== 0);
  outlineImg(img, 0.35);
  shadowEllipse(img, cx + 3, base + 1, w / 2 + 4, 2.4, 60);
  return { img, ax: cx, ay: base };
}

function round(race: number, color: string, w: number, h: number): Sprite {
  const W = w + 12;
  const H = h + 18;
  const img = newImg(W, H);
  const cx = Math.floor(W / 2);
  const base = H - 5;
  const mat = WALL_MATS[race];
  for (let y = base - h; y <= base; y++) {
    const e = Math.sin(((y - (base - h)) / h) * Math.PI) * 0.7 + 0.3;
    const hw = (w / 2) * (0.85 + 0.15 * e);
    for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) {
      let v = 2 + (x < cx - hw * 0.4 ? 1 : x > cx + hw * 0.4 ? -1 : 0) + (bayer(x, y) - 0.5) * 0.4;
      if ((y - base) % 4 === 0) v -= 0.8;
      setPx(img, x, y, pick(mat.ramp, Math.round(v)));
    }
  }
  const rr = roofRamp(race, color, 2);
  for (let y = base - h - 10; y <= base - h + 1; y++) {
    const t = (y - (base - h - 10)) / 11;
    const hw = 1 + t * (w / 2 + 2);
    for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) setPx(img, x, y, pick(rr, Math.round((x < cx ? 3.1 : 1.4) + (1 - t) * 0.4 + (bayer(x, y) - 0.5) * 0.5)));
  }
  arch(img, cx - 2, base - 6, 4, 7, true);
  outlineImg(img, 0.35);
  shadowEllipse(img, cx + 3, base + 1, w / 2 + 4, 2.4, 60);
  return { img, ax: cx, ay: base };
}

// the four sails of a windmill, turned by ang radians: a wooden spar with a strip of cloth on one side of it
function drawSails(img: Img, cx: number, hubY: number, ang: number): void {
  for (let b = 0; b < 4; b++) {
    const a = ang + (b * Math.PI) / 2;
    for (let r = 2; r <= 17; r++) {
      const px = Math.round(cx + Math.cos(a) * r);
      const py = Math.round(hubY + Math.sin(a) * r);
      setPx(img, px, py, WOOD[1]);
      if (r > 5) {
        const nx = Math.round(cx + Math.cos(a) * r - Math.sin(a) * 2);
        const ny = Math.round(hubY + Math.sin(a) * r + Math.cos(a) * 2);
        setPx(img, nx, ny, hexc('#f0e8d0'));
        setPx(img, Math.round((nx + px) / 2), Math.round((ny + py) / 2), hexc('#d8cdb0'));
      }
    }
  }
}

// The windmill. With a frame of 0 or more the sails are part of the picture, turned by that many eighths of a quarter turn;
// with a frame of -1 there are no sails, only the tower, the roof and the hub: the map paints it that way, and the renderer draws the sails over it as a sprite that turns (see windmillSails and windmillFx.ts).
export function windmillSprite(race: number, color: string, frame: number): Sprite {
  const W = 44;
  const H = 54;
  const img = newImg(W, H);
  const cx = 22;
  const base = H - 5;
  const mat = race === 3 ? STONE_MAT : WALL_MATS[race];
  for (let y = base - 26; y <= base; y++) {
    const t = (y - (base - 26)) / 26;
    const hw = 5 + t * 4;
    for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) {
      let v = 2 + (x < cx - hw * 0.4 ? 1 : x > cx + hw * 0.3 ? -1 : 0) + (bayer(x, y) - 0.5) * 0.4;
      if (mat.pattern === 'plank' && y % 3 === 0) v -= 1;
      if (mat.pattern === 'stone' && (y % 4 === 0 || (x + Math.floor(y / 4) * 3) % 6 === 0)) v -= 1;
      setPx(img, x, y, pick(mat.ramp, Math.round(v)));
    }
  }
  arch(img, cx - 2, base - 7, 4, 8, race !== 0);
  windowAt(img, cx - 1, base - 17, mat);
  const rr = roofRamp(race, color, 3);
  for (let y = base - 36; y <= base - 25; y++) {
    const t = (y - (base - 36)) / 11;
    const hw = 1 + t * 8;
    for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) setPx(img, x, y, pick(rr, Math.round((x < cx ? 3.2 : 1.4) + (bayer(x, y) - 0.5) * 0.5)));
  }
  const hubY = base - 26;
  if (frame >= 0) drawSails(img, cx, hubY, (frame * Math.PI) / 8);
  fillRect(img, cx - 1, hubY - 1, 3, 3, WOOD[3]);
  outlineImg(img, 0.35);
  shadowEllipse(img, cx + 3, base + 1, 11, 2.4, 60);
  return { img, ax: cx, ay: base };
}

// The sails of a windmill alone, on a picture the size of the windmill's own with the same anchor, so laid over the windmill without sails it is the whole mill.
// frame 0 to 7 turns the sails through a quarter turn (they look the same after that, as there are four of them).
export const WINDMILL_SAIL_FRAMES = 8;
export function windmillSails(frame: number): Sprite {
  const W = 44;
  const H = 54;
  const img = newImg(W, H);
  const cx = 22;
  const base = H - 5;
  drawSails(img, cx, base - 26, (frame * Math.PI) / (2 * WINDMILL_SAIL_FRAMES));
  fillRect(img, cx - 1, base - 27, 3, 3, WOOD[3]);
  outlineImg(img, 0.35);
  return { img, ax: cx, ay: base };
}

function shed(race: number, color: string, w: number, kind: string): Sprite {
  const W = w + 14;
  const H = 40;
  const img = newImg(W, H);
  const cx = Math.floor(W / 2);
  const base = H - 6;
  const x0 = cx - Math.floor(w / 2);
  const mat = kind === 'smithy' || kind === 'quarry' ? STONE_MAT : WALL_MATS[race];
  const kc = colorRamp(color);
  if (kind === 'market') {
    const alt = race === 0 ? ramp(['#bdb6a4', '#d8d0bc', '#efe8d4']) : race === 1 ? ramp(['#3f7a2e', '#5fa03a', '#8cc63f']) : race === 2 ? ramp(['#1e1410', '#2e201a', '#4a342a']) : ramp(['#44445a', '#62627c', '#8a8aa6']);
    for (const px of [x0, x0 + w - 1]) fillRect(img, px, base - 14, 2, 15, WOOD[2]);
    for (let x = x0 - 2; x < x0 + w + 2; x++) {
      for (let y = base - 20; y < base - 13; y++) {
        const stripe = Math.floor((x - x0 + 2) / 3) % 2 === 0;
        setPx(img, x, y, stripe ? pick(kc, 3 - (y > base - 15 ? 1 : 0)) : pick(alt, 2 - (y > base - 15 ? 1 : 0)));
      }
    }
    fillRect(img, x0 + 3, base - 5, 6, 5, race === 3 ? IRON[3] : race === 2 ? WALL_MATS[2].ramp[3] : WOOD[3]);
    fillRect(img, x0 + 4, base - 7, 4, 3, hexc('#d95a3a'));
    fillRect(img, x0 + w - 10, base - 4, 6, 4, WOOD[2]);
    fillRect(img, x0 + w - 9, base - 6, 3, 3, hexc('#e8c040'));
  } else {
    fillRect(img, x0, base - 14, 2, 15, WOOD[2]);
    fillRect(img, x0 + w - 2, base - 14, 2, 15, WOOD[2]);
    wallFill(img, x0 + 2, base - 14, w - 4, 15, mat, 9);
    fillRect(img, x0 + 4, base - 8, w - 8, 9, DOOR[0]);
    gable(img, cx, base - 25, base - 13, Math.floor(w / 2) + 3, roofRamp(race, color, 2), race, race === 0);
    if (kind === 'sawmill') {
      for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) if (Math.abs(Math.hypot(a - 3, b - 3) - 3) < 0.9 || (a === 3 && b === 3)) setPx(img, cx - 3 + a, base - 6 + b, IRON[(a + b) % 2 ? 4 : 3]);
      for (let k = 0; k < 3; k++) fillRect(img, x0 + w - 1 + 2, base - 2 - k * 3, 9, 3, WOOD[2 + (k % 2)]);
    }
    if (kind === 'smithy') {
      fillRect(img, cx - 5, base - 7, 5, 7, IRON[1]);
      fillRect(img, cx - 4, base - 5, 3, 3, FIRE[1]);
      setPx(img, cx - 3, base - 4, FIRE[3]);
      fillRect(img, cx + 3, base - 4, 5, 2, IRON[3]);
      fillRect(img, cx + 4, base - 2, 3, 3, IRON[2]);
      chimney(img, x0 + w - 6, base - 31, 8, 3);
    }
    if (kind === 'brewery') {
      for (const bx of [x0 + w + 1, x0 + w + 6]) {
        fillRect(img, bx, base - 6, 5, 7, WOOD[2]);
        fillRect(img, bx, base - 4, 5, 1, IRON[2]);
        fillRect(img, bx, base - 1, 5, 1, IRON[2]);
        fillRect(img, bx + 1, base - 7, 3, 1, WOOD[4]);
      }
      chimney(img, x0 + 3, base - 29, 8, 0);
    }
    if (kind === 'quarry') {
      for (const p of [[x0 + w, base - 5, 7, 5], [x0 + w + 4, base - 9, 6, 4], [x0 + w + 9, base - 4, 5, 4]]) {
        fillRect(img, p[0], p[1], p[2], p[3], STONE_MAT.ramp[3]);
        fillRect(img, p[0], p[1] + p[3] - 1, p[2], 1, STONE_MAT.ramp[1]);
      }
    }
  }
  outlineImg(img, 0.35);
  shadowEllipse(img, cx + 3, base + 1, w / 2 + 5, 2.4, 60);
  return { img, ax: cx, ay: base };
}

function mine(race: number): Sprite {
  const F = race === 0 ? WOOD : race === 1 ? WALL_MATS[1].ramp : race === 2 ? WALL_MATS[2].ramp : IRON;
  const W = 40;
  const H = 36;
  const img = newImg(W, H);
  const cx = 20;
  const base = 30;
  const rock = ramp(['#4a4658', '#625d72', '#7d788c', '#9a95a8', '#bdb9c8']);
  for (let y = 6; y <= base; y++) {
    const t = (y - 6) / (base - 6);
    const hw = 6 + t * 13;
    for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) setPx(img, x, y, pick(rock, Math.round((x < cx ? 3 : 1.2) - t * 0.6 + (bayer(x, y) - 0.5) * 0.9)));
  }
  fillRect(img, cx - 6, base - 12, 12, 13, DOOR[0]);
  fillRect(img, cx - 7, base - 13, 2, 14, F[2]);
  fillRect(img, cx + 5, base - 13, 2, 14, F[2]);
  fillRect(img, cx - 7, base - 14, 14, 2, F[3]);
  for (let x = cx - 4; x < cx + 5; x += 4) fillRect(img, x, base, 3, 1, F[1]);
  if (race === 1) for (const dx of [-7, -3, 2, 6]) setPx(img, cx + dx, base - 15, hexc('#79c34f'));
  if (race === 3) for (let y = base - 12; y < base; y += 4) setPx(img, cx - 7, y, IRON[4]);
  fillRect(img, cx - 3, base - 4, 7, 4, WOOD[2]);
  fillRect(img, cx - 3, base - 5, 7, 1, IRON[3]);
  fillRect(img, cx - 2, base - 1, 2, 2, IRON[1]);
  fillRect(img, cx + 3, base - 1, 2, 2, IRON[1]);
  if (race === 2) setPx(img, cx, base - 15, BONE);
  outlineImg(img, 0.35);
  shadowEllipse(img, cx + 3, base + 1, 15, 2.4, 60);
  return { img, ax: cx, ay: base };
}

function well(race: number): Sprite {
  const img = newImg(20, 26);
  const cx = 10;
  const base = 22;
  const mat = race === 1 ? WALL_MATS[1] : race === 2 ? WALL_MATS[2] : STONE_MAT;
  wallFill(img, cx - 6, base - 7, 13, 8, mat, 4);
  fillRect(img, cx - 5, base - 9, 11, 2, mat.ramp[3]);
  fillRect(img, cx - 4, base - 8, 9, 1, hexc('#3f93cf'));
  fillRect(img, cx - 6, base - 18, 2, 11, WOOD[2]);
  fillRect(img, cx + 5, base - 18, 2, 11, WOOD[2]);
  const wr = race === 3 ? SLATE : race === 1 ? ramp(['#3f7a3a', '#5aa04a', '#79c34f', '#98d86a', '#b4ec88']) : race === 2 ? WALL_MATS[2].ramp : WOOD;
  fillRect(img, cx - 8, base - 20, 17, 3, wr[2]);
  fillRect(img, cx - 7, base - 21, 15, 1, wr[3]);
  if (race === 2) setPx(img, cx, base - 22, BONE);
  fillRect(img, cx, base - 17, 1, 8, WOOD[0]);
  fillRect(img, cx - 1, base - 11, 3, 2, WOOD[3]);
  outlineImg(img, 0.35);
  shadowEllipse(img, cx + 2, base + 1, 9, 2.2, 60);
  return { img, ax: cx, ay: base };
}

function dock(race: number, color: string, big: boolean): Sprite {
  const W = big ? 56 : 34;
  const H = big ? 46 : 32;
  const img = newImg(W, H);
  const base = H - 4;
  const len = big ? 46 : 26;
  const wood = race === 3 ? IRON : race === 1 ? WALL_MATS[1].ramp : race === 2 ? WALL_MATS[2].ramp : WOOD;
  for (let y = base - 10; y <= base + 1; y++) {
    for (let x = 4; x < 4 + len; x++) {
      const row = (y - (base - 10)) % 3;
      setPx(img, x, y, pick(wood, 2 + (row === 2 ? -1 : row === 0 ? 1 : 0) + ((x * 7 + y) % 5 === 0 ? -1 : 0)));
    }
  }
  for (let x = 4; x < 4 + len; x += 7) {
    fillRect(img, x, base - 12, 2, 4, wood[1]);
    fillRect(img, x, base + 2, 2, 5, wood[0]);
  }
  fillRect(img, 4, base + 2, len, 1, wood[0]);
  fillRect(img, 6, base - 17, 7, 6, WALL_MATS[race].ramp[2]);
  fillRect(img, 5, base - 20, 9, 3, roofRamp(race, color, 2)[2]);
  if (big) {
    fillRect(img, 22, base - 26, 2, 16, WOOD[1]);
    fillRect(img, 22, base - 26, 12, 2, WOOD[2]);
    fillRect(img, 33, base - 24, 1, 8, hexc('#c8c4d8'));
    fillRect(img, 14, base - 19, 12, 9, WALL_MATS[race].ramp[2]);
    fillRect(img, 13, base - 23, 14, 4, roofRamp(race, color, 3)[2]);
    fillRect(img, 36, base - 15, 5, 5, WOOD[3]);
    fillRect(img, 42, base - 14, 4, 4, WOOD[2]);
  } else {
    fillRect(img, 18, base - 16, 5, 6, WOOD[3]);
    fillRect(img, 18, base - 12, 5, 1, IRON[2]);
  }
  outlineImg(img, 0.35);
  return { img, ax: 5, ay: base };
}

function temple(race: number, color: string): Sprite {
  const base = houseSprite(race, color, { w: 24, wallH: 16, roofH: 12, floors: 1, mat: race === 3 ? STONE_MAT : WALL_MATS[race], windows: 2, chimney: false, tier: 3, extra: '' });
  const img = base.img;
  const cx = base.ax;
  const topY = 2;
  if (race === 0) {
    fillRect(img, cx - 1, topY, 3, 9, STONE_MAT.ramp[2]);
    fillRect(img, cx - 4, topY + 3, 9, 3, STONE_MAT.ramp[2]);
    fillRect(img, cx - 1, topY + 3, 3, 3, hexc('#ffe45a'));
  } else if (race === 1) {
    for (const p of [[0, 0], [-1, 1], [1, 1], [-2, 2], [2, 2], [0, 2], [0, 3]]) setPx(img, cx + p[0], topY + p[1], hexc('#79c34f'));
    fillRect(img, cx - 1, topY + 4, 3, 2, hexc('#ffe45a'));
  } else if (race === 2) {
    fillRect(img, cx, topY, 1, 9, BONE);
    fillRect(img, cx - 3, topY, 7, 5, BONE);
    setPx(img, cx - 2, topY + 2, hexc('#2a1c18'));
    setPx(img, cx + 2, topY + 2, hexc('#2a1c18'));
    setPx(img, cx, topY + 3, hexc('#2a1c18'));
  } else {
    fillRect(img, cx - 3, topY + 2, 7, 6, STONE_MAT.ramp[3]);
    for (let k = 0; k < 4; k++) setPx(img, cx - 2 + k * 2, topY + 4, hexc('#7fd0ff'));
  }
  outlineImg(img, 0.35);
  return base;
}

const GAB: House = { w: 22, wallH: 10, roofH: 12, floors: 1, mat: WALL_MATS[0], windows: 2, chimney: true, tier: 2, extra: '' };

export const HOUSE_TIER_COUNT = 5;

export function buildingSprite(key: string, race: number, color: string, tier: number): Sprite {
  const wm = WALL_MATS[race];
  const sm = race === 2 ? WALL_MATS[2] : STONE_MAT;
  switch (key) {
    case 'house':
      if (tier <= 0) return tent(race, color);
      if (tier === 1) return houseSprite(race, color, { ...GAB, w: 16, wallH: 8, roofH: 9, windows: 0, chimney: false, mat: wm, tier: 1 });
      if (tier === 2) return houseSprite(race, color, { ...GAB, mat: wm });
      if (tier === 3) return houseSprite(race, color, { ...GAB, w: 26, wallH: 20, roofH: 12, floors: 2, mat: sm, upper: wm, windows: 3, tier: 3 });
      return houseSprite(race, color, { ...GAB, w: 30, wallH: 22, roofH: 13, floors: 2, mat: sm, upper: wm, windows: 3, tier: 4, extra: 'tower' });
    case 'townhall':
      return houseSprite(race, color, { ...GAB, w: 32, wallH: 18, roofH: 14, floors: 2, mat: sm, upper: wm, windows: 3, tier: 4, extra: 'banner' });
    case 'tavern':
      return houseSprite(race, color, { ...GAB, w: 28, wallH: 14, roofH: 12, floors: 2, mat: wm, upper: wm, windows: 3, tier: 3, extra: 'sign' });
    case 'barracks':
      return houseSprite(race, color, { ...GAB, w: 34, wallH: 12, roofH: 8, windows: 3, mat: sm, tier: 3, chimney: false, extra: 'banner' });
    case 'temple':
      return temple(race, color);
    case 'windmill':
      // the sails turn, so they are not part of the map: the renderer draws them over the mill (see windmillFx.ts)
      return windmillSprite(race, color, -1);
    case 'granary':
      return round(race, color, 18, 14);
    case 'sawmill':
    case 'brewery':
    case 'smithy':
    case 'quarry':
      return shed(race, color, key === 'brewery' ? 22 : 24, key);
    case 'market':
      return shed(race, color, 24, 'market');
    case 'mine':
      return mine(race);
    case 'well':
      return well(race);
    case 'watchtower':
      return towerSprite(race, color, 12, 32, false, true);
    case 'archertower':
      return towerSprite(race, color, 14, 28, true, false);
    case 'fishdock':
      return dock(race, color, false);
    case 'harbor':
      return dock(race, color, true);
    default:
      return houseSprite(race, color, { ...GAB, mat: wm });
  }
}
