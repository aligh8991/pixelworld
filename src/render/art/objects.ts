import { newImg, setPx, getPx, fillRect, outlineImg, shadowEllipse } from './img';
import type { Img, Sprite } from './img';
import { ramp, pick, bayer, hash01, hexc, mix, dark, colorRamp } from './color';
import { createRng } from '../../sim/rng';

const LX = -0.5;
const LY = -0.65;
const LZ = 0.58;

const TREE_RAMP = ramp(['#24523a', '#2f6a3a', '#3f8a38', '#5fae43', '#8ad45a', '#b6ec7c']);
const PINE_RAMP = ramp(['#1f4a40', '#2a6048', '#3a7c54', '#55a064', '#7cc47c']);
const STONE = ramp(['#4a4658', '#6b6678', '#8e8a9c', '#b0acbc', '#cfcbd8']);
const WOOD = ramp(['#4a2f1c', '#6e4626', '#92602f', '#b47c42', '#d09a5a']);
const ROCK_RAMP = ramp(['#3f3b4c', '#58536a', '#767188', '#9792a8', '#bdb9cc']);
const SNOW_RAMP = ramp(['#8a9cc0', '#b0c0dc', '#d4e0f0', '#eef4fb', '#ffffff']);
const WHEAT = ramp(['#8a6420', '#b88a2a', '#dcae3c', '#f2d35a', '#ffe98a']);
const DIRT = ramp(['#6e4a2c', '#8a5e38', '#a87848', '#c4925c']);

interface Blob {
  x: number;
  y: number;
  r: number;
  sy: number;
}

function paintBlobs(img: Img, blobs: Blob[], pal: number[], seed: number, speck: number, span: number): void {
  const len = Math.sqrt(LX * LX + LY * LY + LZ * LZ);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      let bestScore = -9;
      let nx = 0;
      let ny = 0;
      let nz = 0;
      let found = false;
      for (const b of blobs) {
        const dx = (x + 0.5 - b.x) / b.r;
        const dy = (y + 0.5 - b.y) / (b.r * b.sy);
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        const z = Math.sqrt(1 - d2);
        const score = z + b.y * 0.03;
        if (score > bestScore) {
          bestScore = score;
          nx = dx;
          ny = dy;
          nz = z;
          found = true;
        }
      }
      if (!found) continue;
      const lam = (nx * LX + ny * LY + nz * LZ) / len;
      let idx = (lam * 0.5 + 0.5) * span + (bayer(x, y) - 0.5) * 0.9;
      const r = hash01(x + seed * 17, y * 3 + seed);
      if (r < speck) idx -= 1;
      else if (r > 1 - speck * 0.6) idx += 1;
      setPx(img, x, y, pick(pal, Math.round(idx)));
    }
  }
}

export function treeSprite(variant: number): Sprite {
  const rng = createRng(7000 + variant * 131);
  const img = newImg(30, 34);
  const trunk = ramp(['#4a2f1c', '#6e4626', '#8a5a30']);
  for (let y = 23; y < 32; y++) {
    setPx(img, 14, y, trunk[2]);
    setPx(img, 15, y, trunk[1]);
    setPx(img, 16, y, trunk[0]);
  }
  setPx(img, 13, 31, trunk[1]);
  setPx(img, 17, 31, trunk[0]);
  const R0 = 7 + (variant % 3) * 0.6;
  const blobs: Blob[] = [{ x: 15, y: 13.5, r: R0, sy: 0.92 }];
  const k = 6 + (variant % 3);
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + rng.next() * 0.6;
    const dist = R0 * 0.66 + rng.next() * 1.6;
    blobs.push({ x: 15 + Math.cos(a) * dist * 1.15, y: 14 + Math.sin(a) * dist * 0.85, r: 4.4 + rng.next() * 1.6, sy: 0.9 });
  }
  paintBlobs(img, blobs, TREE_RAMP, variant, 0.12, 5.4);
  outlineImg(img, 0.34);
  shadowEllipse(img, 18, 31, 10, 3, 70);
  return { img, ax: 15, ay: 31 };
}

export function pineSprite(variant: number, snowy: boolean): Sprite {
  const img = newImg(26, 38);
  const cx = 13;
  for (let y = 30; y < 36; y++) {
    setPx(img, 12, y, WOOD[2]);
    setPx(img, 13, y, WOOD[1]);
  }
  const tiers = 4;
  for (let i = tiers - 1; i >= 0; i--) {
    const topY = 2 + i * 7;
    const h = 10 + i;
    const hwBase = 4.2 + i * 2.2;
    for (let y = topY; y < topY + h; y++) {
      const t = (y - topY) / (h - 1);
      const hw = 0.8 + (hwBase - 0.8) * t;
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw - 1); x++) {
        const u = (x + 0.5 - cx) / hw;
        let v = 2.4 - u * 1.5 - t * 0.5 + (bayer(x, y) - 0.5) * 0.8;
        if (hash01(x + variant, y) < 0.1) v -= 1;
        let c = pick(PINE_RAMP, Math.round(v));
        if (snowy && t < 0.5 - Math.abs(u) * 0.25) c = pick(SNOW_RAMP, Math.round(3 - u * 1.2 + (bayer(x, y) - 0.5)));
        setPx(img, x, y, c);
      }
    }
  }
  outlineImg(img, 0.34);
  shadowEllipse(img, 15, 35, 9, 2.6, 70);
  return { img, ax: 13, ay: 35 };
}

export function boulderSprite(variant: number, iron: boolean): Sprite {
  const img = newImg(20, 17);
  const blobs: Blob[] = [
    { x: 10, y: 9, r: 7, sy: 0.72 },
    { x: 5.5, y: 10.5, r: 4.5, sy: 0.7 },
    { x: 14.5, y: 10.5, r: 4.6, sy: 0.7 },
  ];
  paintBlobs(img, blobs, ROCK_RAMP, variant + 40, 0.1, 4.4);
  if (iron) {
    for (let i = 0; i < 7; i++) {
      const x = 4 + Math.floor(hash01(i, variant) * 12);
      const y = 6 + Math.floor(hash01(variant, i + 9) * 7);
      if (getPx(img, x, y) !== 0) setPx(img, x, y, i % 2 ? hexc('#e0833a') : hexc('#b85a24'));
    }
  }
  outlineImg(img, 0.34);
  shadowEllipse(img, 12, 15, 8, 2.2, 60);
  return { img, ax: 10, ay: 14 };
}

export function moundSprite(variant: number): Sprite {
  const img = newImg(26, 14);
  const pal = ramp(['#6e6238', '#8a7c46', '#a99a5c', '#c4b472', '#dccf8c']);
  paintBlobs(img, [{ x: 13, y: 10, r: 11, sy: 0.55 }, { x: 7, y: 10, r: 6, sy: 0.5 }], pal, variant + 70, 0.08, 4.4);
  outlineImg(img, 0.5);
  return { img, ax: 13, ay: 11 };
}

export function peakSprite(variant: number, snowy: boolean): Sprite {
  const W = 46;
  const H = 42;
  const img = newImg(W, H);
  const rng = createRng(9100 + variant * 53);
  const peaks = [
    { x: 21 + rng.int(5) - 2, top: 3 + rng.int(3), s: 0.8 + rng.next() * 0.12 },
    { x: 34 + rng.int(4), top: 13 + rng.int(4), s: 0.9 },
    { x: 9 + rng.int(3), top: 18 + rng.int(3), s: 0.95 },
  ];
  const baseY = 35;
  const cap = snowy ? 15 : 5;
  for (let x = 0; x < W; x++) {
    let top = 999;
    let owner = 0;
    for (let i = 0; i < peaks.length; i++) {
      const p = peaks[i];
      const jag = (hash01(x * 3 + variant, p.top) - 0.5) * 1.8;
      const t = p.top + Math.abs(x + 0.5 - p.x) / p.s + jag;
      if (t < top) {
        top = t;
        owner = i;
      }
    }
    const base = baseY - Math.round((Math.abs(x - W / 2) / (W / 2)) * 4);
    if (top > base - 2) continue;
    const p = peaks[owner];
    const side = x + 0.5 < p.x ? 1 : 0;
    const capDepth = cap * (0.7 + 0.3 * hash01(x, variant)) * (1.2 - p.top / 30);
    for (let y = Math.ceil(top); y <= base; y++) {
      const depth = (y - top) / (base - top + 1);
      let v = (side ? 3.4 : 1.2) - depth * 0.9;
      if (Math.abs(x + 0.5 - p.x) < 1.1) v = side ? 3.8 : 0.8;
      if ((x * 2 + y * 3 + owner * 5) % 11 === 0 && depth > 0.15) v -= 1.2;
      v += (bayer(x, y) - 0.5) * 0.8;
      let c = pick(ROCK_RAMP, Math.round(v));
      if (y - top < capDepth) c = pick(SNOW_RAMP, Math.round((side ? 3.6 : 1.7) + (bayer(x, y) - 0.5) * 0.9));
      setPx(img, x, y, c);
    }
  }
  outlineImg(img, 0.32);
  shadowEllipse(img, W / 2 + 4, baseY + 2, W * 0.42, 3, 60);
  return { img, ax: W / 2, ay: baseY };
}

export function wheatSprite(variant: number): Sprite {
  const img = newImg(14, 16);
  for (let i = 0; i < 5; i++) {
    const x = 1 + i * 2 + (hash01(i, variant) > 0.5 ? 1 : 0);
    const h = 8 + Math.floor(hash01(variant, i) * 4);
    for (let y = 15 - h; y < 15; y++) setPx(img, x, y, y < 15 - h + 4 ? WHEAT[2 + (i % 2)] : hexc('#6aa03a'));
    setPx(img, x, 15 - h - 1, WHEAT[4]);
  }
  return { img, ax: 7, ay: 15 };
}

export function hopsSprite(): Sprite {
  const img = newImg(14, 18);
  for (let y = 2; y < 17; y++) setPx(img, 7, y, WOOD[1]);
  for (let y = 3; y < 16; y += 2) {
    setPx(img, 6, y, hexc('#5fae3c'));
    setPx(img, 8, y + 1, hexc('#4a8a30'));
    setPx(img, 5, y, hexc('#8fc84a'));
    setPx(img, 9, y + 1, hexc('#b6d95a'));
  }
  return { img, ax: 7, ay: 17 };
}

const HOUSE_WALLS = [
  ramp(['#7a4a2a', '#9a6a3a', '#c08c52', '#d8a868']),
  ramp(['#8c7a4c', '#b09c68', '#d0bc88', '#e6d6a6']),
  ramp(['#2e1f1a', '#46322a', '#5e463a', '#765a4a']),
  ramp(['#4e4a5e', '#6a667c', '#8884a0', '#a6a2bc']),
];

export function houseSprite(race: number, colorHex: string): Sprite {
  const img = newImg(30, 30);
  let roof = colorRamp(colorHex);
  if (race === 1) roof = roof.map((c) => mix(c, hexc('#4f9d3a'), 0.3));
  if (race === 2) roof = roof.map((c) => mix(dark(c, 0.8), hexc('#3a2a24'), 0.3));
  if (race === 3) roof = roof.map((c) => mix(c, hexc('#6a667c'), 0.25));
  const wall = HOUSE_WALLS[race];
  for (let y = 16; y <= 26; y++) {
    for (let x = 6; x <= 23; x++) {
      let v = 2;
      const ly = y - 16;
      if (race === 3) {
        if (ly % 4 === 3 || (x + Math.floor(ly / 4) * 3) % 6 === 0) v = 1;
      } else if (ly % 3 === 2) v = 1;
      if (x === 6) v += 1;
      if (x === 23) v -= 1;
      if (y >= 25) v -= 1;
      if (y <= 17) v -= 1;
      v += (bayer(x, y) - 0.5) * 0.4;
      setPx(img, x, y, pick(wall, Math.round(v)));
    }
  }
  const doorC = ramp(['#2e1c12', '#4e3020', '#6e4630']);
  for (let y = 20; y <= 26; y++) for (let x = 13; x <= 16; x++) setPx(img, x, y, doorC[x === 13 ? 2 : 1]);
  for (let x = 13; x <= 16; x++) setPx(img, x, 20, doorC[0]);
  setPx(img, 15, 23, hexc('#e8c050'));
  for (const wx of [8, 19]) {
    fillRect(img, wx - 1, 18, 5, 4, wall[0]);
    fillRect(img, wx, 19, 3, 2, hexc('#9fd3ee'));
    setPx(img, wx, 19, hexc('#e8f6ff'));
    setPx(img, wx + 1, 19, wall[0]);
    setPx(img, wx + 1, 20, wall[0]);
  }
  for (let y = 3; y <= 17; y++) {
    const t = (y - 3) / 14;
    const half = 1.5 + t * 13.2;
    const band = Math.floor((y - 3) / 3);
    for (let x = Math.round(15 - half); x < Math.round(15 + half); x++) {
      const side = x < 15 ? 1 : 0;
      const edge = (x + (band % 2) * 2) % 4 === 0;
      let v = (side ? 3.1 : 1.5) + (1 - t) * 0.5 - (edge ? 0.9 : 0) - (y === 17 ? 1.4 : 0);
      v += (bayer(x, y) - 0.5) * 0.6;
      setPx(img, x, y, pick(roof, Math.round(v)));
    }
  }
  setPx(img, 14, 3, roof[4]);
  setPx(img, 15, 3, roof[4]);
  if (race === 0 || race === 3) {
    fillRect(img, 20, 5, 3, 8, STONE[2]);
    fillRect(img, 20, 5, 1, 8, STONE[3]);
    fillRect(img, 22, 5, 1, 8, STONE[1]);
    fillRect(img, 19, 4, 5, 2, STONE[3]);
  }
  if (race === 1) {
    for (const p of [[14, 2], [15, 1], [16, 2], [13, 3]]) setPx(img, p[0], p[1], hexc('#79c34f'));
  }
  if (race === 2) {
    for (const p of [[15, 2], [15, 1], [15, 0], [11, 6], [19, 6]]) setPx(img, p[0], p[1], hexc('#3a2a24'));
  }
  outlineImg(img, 0.36);
  shadowEllipse(img, 17, 27, 11, 2.6, 60);
  return { img, ax: 15, ay: 26 };
}

export function centerSprite(colorHex: string): Sprite {
  const img = newImg(32, 36);
  const kc = colorRamp(colorHex);
  for (let y = 24; y <= 33; y++) {
    for (let x = 2; x <= 29; x++) {
      const dx = (x - 15.5) / 14;
      const dy = (y - 28.5) / 5;
      if (dx * dx + dy * dy > 1) continue;
      const v = 2.6 + (bayer(x, y) - 0.5) * 1.2 - (dy > 0.3 ? 0.9 : 0) + (dx < -0.4 ? 0.5 : 0);
      setPx(img, x, y, pick(STONE, Math.round(v)));
    }
  }
  for (let y = 4; y <= 30; y++) {
    setPx(img, 15, y, WOOD[3]);
    setPx(img, 16, y, WOOD[1]);
  }
  setPx(img, 15, 3, hexc('#ffd23a'));
  setPx(img, 16, 3, hexc('#e8b832'));
  for (let x = 0; x < 12; x++) {
    const wave = Math.round(Math.sin(x * 0.7) * 1.2);
    for (let y = 5; y < 15 - Math.floor(x / 4); y++) {
      const v = 3.2 - x * 0.12 - (y - 5) * 0.08 + (bayer(x, y) - 0.5) * 0.5;
      setPx(img, 17 + x, y + wave, pick(kc, Math.round(v)));
    }
  }
  const fire = [hexc('#7a1f10'), hexc('#e8541c'), hexc('#ff9a22'), hexc('#ffe45a')];
  fillRect(img, 5, 29, 7, 2, WOOD[1]);
  for (let i = 0; i < 4; i++) fillRect(img, 6 + (i % 2), 27 - i * 2, 5 - i, 2, fire[i]);
  outlineImg(img, 0.36);
  return { img, ax: 16, ay: 31 };
}

export function stockpileSprite(): Sprite {
  const img = newImg(26, 20);
  const logs = [[5, 14], [11, 14], [17, 14], [8, 9], [14, 9], [11, 4]];
  for (const l of logs) {
    for (let y = -3; y <= 3; y++) {
      for (let x = -3; x <= 3; x++) {
        const d = Math.hypot(x, y);
        if (d > 3.3) continue;
        setPx(img, l[0] + x, l[1] + y, d < 1.2 ? WOOD[4] : d < 2.3 ? WOOD[3] : WOOD[1]);
      }
    }
  }
  paintBlobs(img, [{ x: 22, y: 14, r: 3.6, sy: 0.8 }, { x: 20, y: 11, r: 2.8, sy: 0.8 }], ROCK_RAMP, 3, 0.1, 4.4);
  outlineImg(img, 0.36);
  return { img, ax: 13, ay: 18 };
}

// ---- walls, gates and the keep: 3/4 view boxes with a lit top and a front face ----

function boxPixels(img: Img, M: number, x0: number, x1: number, y0: number, y1: number, lift: number, stone: boolean): void {
  const topPal = stone ? STONE : WOOD;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let v = 3 + (bayer(x, y) - 0.5) * 0.6;
      if (stone && (x + y) % 5 === 0) v -= 0.8;
      if (y === y0) v += 1;
      if (!stone && (x - x0) % 3 === 2) v -= 0.8;
      setPx(img, x, M + y - lift, pick(topPal, Math.round(v)));
    }
  }
  for (let fy = 0; fy < lift; fy++) {
    const y = M + y1 - lift + 1 + fy;
    for (let x = x0; x <= x1; x++) {
      let v = 2 - (fy / lift) * 0.9;
      if (stone) {
        if (fy % 3 === 2) v -= 1.1;
        else if ((x + Math.floor(fy / 3) * 2) % 5 === 0) v -= 1.1;
      } else {
        const c = (x - x0) % 3;
        v = c === 0 ? 3 : c === 1 ? 2 : 1.2;
        v -= (fy / lift) * 0.8;
        if (fy === 0) v += 0.6;
      }
      if (x === x0) v += 1;
      if (x === x1) v -= 1;
      v += (bayer(x, y) - 0.5) * 0.4;
      setPx(img, x, y, pick(topPal, Math.round(v)));
    }
  }
}

export const WALL_M = 20;

export function wallSprite(stone: boolean, mask: number): Sprite {
  const L = stone ? 7 : 9;
  const img = newImg(16, WALL_M + 16);
  if (mask & 1) boxPixels(img, WALL_M, 5, 10, 0, 4, L, stone);
  if (mask & 8) boxPixels(img, WALL_M, 0, 4, 5, 10, L, stone);
  if (mask & 2) boxPixels(img, WALL_M, 11, 15, 5, 10, L, stone);
  boxPixels(img, WALL_M, 5, 10, 5, 10, L, stone);
  if (mask & 4) boxPixels(img, WALL_M, 5, 10, 11, 15, L, stone);
  outlineImg(img, 0.32);
  if (mask & 1) for (let x = 5; x <= 10; x++) setPx(img, x, WALL_M - L - 1, 0);
  return { img, ax: 0, ay: WALL_M };
}

export function gateSprite(stone: boolean, mask: number, colorHex: string): Sprite {
  const L = stone ? 7 : 9;
  const img = newImg(16, WALL_M + 16);
  const horizontal = (mask & 10) !== 0 && (mask & 5) === 0;
  const floor = (x: number, y: number): number => pick(DIRT, Math.round(1.6 + (bayer(x, y) - 0.5) * 1.4 + (hash01(x, y) - 0.5)));
  if (horizontal) {
    for (let y = 0; y < 16; y++) for (let x = 4; x <= 11; x++) setPx(img, x, WALL_M + y, floor(x, y));
    boxPixels(img, WALL_M, 0, 3, 5, 10, L, stone);
    boxPixels(img, WALL_M, 12, 15, 5, 10, L, stone);
    boxPixels(img, WALL_M, 2, 5, 5, 10, L + 4, stone);
    boxPixels(img, WALL_M, 10, 13, 5, 10, L + 4, stone);
    boxPixels(img, WALL_M, 6, 9, 5, 6, L + 8, stone);
  } else {
    for (let y = 4; y <= 11; y++) for (let x = 0; x < 16; x++) setPx(img, x, WALL_M + y, floor(x, y));
    boxPixels(img, WALL_M, 5, 10, 0, 3, L, stone);
    boxPixels(img, WALL_M, 5, 10, 12, 15, L, stone);
    boxPixels(img, WALL_M, 5, 10, 2, 5, L + 4, stone);
    boxPixels(img, WALL_M, 5, 10, 10, 13, L + 4, stone);
    boxPixels(img, WALL_M, 5, 10, 7, 8, L + 8, stone);
  }
  outlineImg(img, 0.32);
  if (stone) {
    const kc = colorRamp(colorHex);
    const fx = horizontal ? 3 : 7;
    const fy = WALL_M + (horizontal ? 5 : 2) - L - 4 - 6;
    for (let i = 0; i < 6; i++) setPx(img, fx, fy + i, WOOD[1]);
    for (let y = 0; y < 3; y++) for (let x = 1; x < 6; x++) setPx(img, fx + x, fy + y, pick(kc, 3 - Math.floor(x / 3)));
  }
  return { img, ax: 0, ay: WALL_M };
}

export function keepSprite(colorHex: string): Sprite {
  const M = 22;
  const img = newImg(32, M + 32);
  const kc = colorRamp(colorHex);
  boxPixels(img, M, 1, 6, 5, 10, 22, true);
  boxPixels(img, M, 25, 30, 5, 10, 22, true);
  boxPixels(img, M, 4, 27, 9, 28, 15, true);
  const roofTop = M + 9 - 15;
  const roofBottom = M + 28 - 15;
  for (let x = 6; x <= 25; x += 4) fillRect(img, x, roofBottom - 1, 2, 2, STONE[4]);
  fillRect(img, 8, roofTop + 3, 16, roofBottom - roofTop - 6, STONE[2]);
  fillRect(img, 8, roofTop + 3, 16, 1, STONE[1]);
  boxPixels(img, M, 1, 6, 25, 30, 22, true);
  boxPixels(img, M, 25, 30, 25, 30, 22, true);
  const doorY = M + 28 - 8;
  for (let y = doorY; y <= M + 28; y++) for (let x = 13; x <= 18; x++) setPx(img, x, y, y < doorY + 2 && (x === 13 || x === 18) ? WOOD[0] : x % 2 ? WOOD[1] : WOOD[0]);
  fillRect(img, 13, doorY - 1, 6, 1, STONE[0]);
  setPx(img, 17, doorY + 4, hexc('#e8c050'));
  for (const wx of [8, 23]) fillRect(img, wx, M + 28 - 11, 1, 4, STONE[0]);
  outlineImg(img, 0.32);
  for (let y = roofTop - 10; y < roofTop + 4; y++) setPx(img, 16, y, WOOD[1]);
  for (let x = 0; x < 9; x++) {
    const wave = Math.round(Math.sin(x * 0.8) * 1);
    for (let y = 0; y < 6 - Math.floor(x / 4); y++) setPx(img, 17 + x, roofTop - 10 + y + wave, pick(kc, 3 - Math.floor(x / 4)));
  }
  return { img, ax: 0, ay: M };
}

export function rubbleSprite(): Sprite {
  const img = newImg(16, 18);
  paintBlobs(img, [{ x: 8, y: 11, r: 6.5, sy: 0.6 }, { x: 4, y: 12, r: 3.4, sy: 0.7 }], ROCK_RAMP, 5, 0.1, 4.4);
  outlineImg(img, 0.34);
  return { img, ax: 0, ay: 2 };
}
