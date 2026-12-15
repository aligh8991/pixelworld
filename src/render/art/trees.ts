import { newImg, setPx, outlineImg, shadowEllipse } from './img';
import type { Img, Sprite } from './img';
import { ramp, pick, bayer, hash01, hexc } from './color';
import { createRng } from '../../sim/rng';

// Trees for the biomes. Each function draws one tree with the same light (from the top left) as the other objects.
const LX = -0.5;
const LY = -0.65;
const LZ = 0.58;

const TREE_RAMP = ramp(['#24523a', '#2f6a3a', '#3f8a38', '#5fae43', '#8ad45a', '#b6ec7c']);
const AUTUMN_RAMPS = [
  ramp(['#7a2a14', '#a63a1a', '#cf5424', '#ea7a2c', '#f6a43c', '#fcc864']),
  ramp(['#8a3410', '#b8561a', '#dc7a22', '#f0a02e', '#f8c44a', '#fde27a']),
  ramp(['#5a1e1e', '#842828', '#ac3a30', '#d0543a', '#e8785a', '#f4a082']),
];
const BIRCH_RAMP = ramp(['#3f7a34', '#58983c', '#78b848', '#9bd45a', '#c2ea7c', '#e0f7a0']);
const BIRCH_TRUNK = ramp(['#3a342c', '#9a9688', '#d4d0c2', '#f4f2e8']);
const JUNGLE_RAMP = ramp(['#0e3a22', '#145a2c', '#1c7a34', '#2a9a40', '#42b850', '#6ad468']);
const SAVANNA_RAMP = ramp(['#46642a', '#5e7e34', '#7a9a3e', '#9bb84c', '#bcd262']);
const PALM_RAMP = ramp(['#1c5a2c', '#2a7a36', '#3e9a42', '#5cba52', '#86d672']);
const CACTUS_RAMP = ramp(['#2a5a3a', '#3a7a48', '#4e9a58', '#6cba6c', '#94d68c']);
const TRUNK = ramp(['#3a2414', '#5a3a1e', '#7a5028', '#9a6a34']);
const BAOBAB = ramp(['#4a3a30', '#6a5240', '#8a6e56', '#a88c70', '#c4a88a']);
const SPRUCE_RAMP = ramp(['#16382f', '#1f4a3c', '#2c6048', '#3e7a5c', '#5c9a74']);
const SNOW_RAMP = ramp(['#8a9cc0', '#b0c0dc', '#d4e0f0', '#eef4fb', '#ffffff']);
const FROST = ramp(['#58706a', '#728a82', '#92aaa0', '#b6cbc2', '#dae8e2']);
const DEAD = ramp(['#3a3030', '#54463e', '#70604f', '#8e7c68']);
const SHRUB = ramp(['#6a5a30', '#8a7a48', '#a8985c', '#c8b878']);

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

function line(img: Img, x0: number, y0: number, x1: number, y1: number, c: number): void {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const xe = Math.round(x1);
  const ye = Math.round(y1);
  const dx = Math.abs(xe - x);
  const dy = Math.abs(ye - y);
  const sx = x < xe ? 1 : -1;
  const sy = y < ye ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 200; guard++) {
    setPx(img, x, y, c);
    if (x === xe && y === ye) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

// the ordinary round tree, in any leaf palette
export function leafyTreeSprite(variant: number, pal: number[]): Sprite {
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
  paintBlobs(img, blobs, pal, variant, 0.12, 5.4);
  outlineImg(img, 0.34);
  shadowEllipse(img, 18, 31, 10, 3, 70);
  return { img, ax: 15, ay: 31 };
}

// red, orange and golden leaves
export function autumnTreeSprite(variant: number, scheme: number): Sprite {
  return leafyTreeSprite(variant + 3, AUTUMN_RAMPS[scheme % AUTUMN_RAMPS.length]);
}

export function treeLeavesRamp(): number[] {
  return TREE_RAMP;
}

export function birchSprite(variant: number): Sprite {
  const rng = createRng(7300 + variant * 61);
  const img = newImg(28, 34);
  for (let y = 19; y < 32; y++) {
    setPx(img, 13, y, BIRCH_TRUNK[3]);
    setPx(img, 14, y, BIRCH_TRUNK[2]);
    setPx(img, 15, y, BIRCH_TRUNK[1]);
    if (hash01(y, variant + 5) < 0.34) setPx(img, 14, y, BIRCH_TRUNK[0]);
  }
  setPx(img, 12, 31, BIRCH_TRUNK[1]);
  setPx(img, 16, 31, BIRCH_TRUNK[0]);
  const R0 = 5.6 + (variant % 3) * 0.5;
  const blobs: Blob[] = [{ x: 14, y: 12, r: R0, sy: 0.98 }];
  const k = 5 + (variant % 2);
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + rng.next() * 0.7;
    const dist = R0 * 0.7 + rng.next() * 1.2;
    blobs.push({ x: 14 + Math.cos(a) * dist, y: 12.5 + Math.sin(a) * dist * 0.95, r: 3.6 + rng.next() * 1.2, sy: 0.95 });
  }
  paintBlobs(img, blobs, BIRCH_RAMP, variant + 11, 0.12, 5.4);
  outlineImg(img, 0.34);
  shadowEllipse(img, 16, 31, 8, 2.6, 70);
  return { img, ax: 14, ay: 31 };
}

function cactusPart(img: Img, x0: number, x1: number, y0: number, y1: number, seed: number): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((y === y0 && (x === x0 || x === x1)) && x1 - x0 >= 2) continue;
      let v = 2.4 + (bayer(x, y) - 0.5) * 0.6;
      if (x === x0) v += 1.1;
      else if (x === x1) v -= 1.4;
      else if ((x - x0) % 2 === 0 && x1 - x0 >= 3) v -= 0.7;
      setPx(img, x, y, pick(CACTUS_RAMP, Math.round(v)));
      if (hash01(x + seed, y * 5) < 0.05) setPx(img, x, y, hexc('#eef2c8'));
    }
  }
}

export function cactusSprite(variant: number): Sprite {
  const img = newImg(22, 36);
  if (variant % 3 === 0) {
    cactusPart(img, 9, 12, 5, 33, 3);
    cactusPart(img, 3, 5, 12, 21, 4);
    cactusPart(img, 6, 9, 19, 21, 5);
    cactusPart(img, 16, 18, 8, 17, 6);
    cactusPart(img, 12, 16, 15, 17, 7);
  } else if (variant % 3 === 1) {
    cactusPart(img, 8, 11, 13, 33, 8);
    cactusPart(img, 14, 16, 16, 25, 9);
    cactusPart(img, 11, 14, 23, 25, 10);
  } else {
    for (let y = 22; y <= 33; y++) {
      const t = (y - 27.5) / 5.8;
      const hw = 6.2 * Math.sqrt(Math.max(0, 1 - t * t));
      for (let x = Math.ceil(11 - hw); x <= Math.floor(10.99 + hw); x++) {
        const u = (x + 0.5 - 11) / Math.max(1, hw);
        let v = 2.6 - u * 1.5 + (bayer(x, y) - 0.5) * 0.6;
        if ((x - 5) % 3 === 0) v -= 0.9;
        setPx(img, x, y, pick(CACTUS_RAMP, Math.round(v)));
      }
    }
    setPx(img, 10, 21, hexc('#f27aa6'));
    setPx(img, 11, 21, hexc('#ffd0e0'));
    setPx(img, 12, 21, hexc('#f27aa6'));
    setPx(img, 11, 20, hexc('#f27aa6'));
  }
  outlineImg(img, 0.34);
  shadowEllipse(img, 12, 34, 7, 2.2, 70);
  return { img, ax: 11, ay: 33 };
}

export function palmSprite(variant: number): Sprite {
  const img = newImg(42, 40);
  const lean = variant % 2 === 0 ? 1 : -1;
  const tx = 20 + lean * 5;
  const ty = 14;
  for (let y = 38; y >= ty; y--) {
    const t = (38 - y) / (38 - ty);
    const x = 20 + Math.round(lean * 5 * t * t);
    const ring = y % 3 === 0;
    setPx(img, x, y, ring ? TRUNK[1] : TRUNK[3]);
    setPx(img, x + 1, y, ring ? TRUNK[0] : TRUNK[2]);
  }
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = Math.PI * (-1.08 + (1.16 * i) / (fronds - 1));
    const len = 11 + (i % 2) * 2 + (variant % 3);
    for (let s = 1; s <= len; s++) {
      const t = s / len;
      const x = tx + 1 + Math.cos(a) * s;
      const y = ty + Math.sin(a) * s * 0.5 + t * t * 8;
      const up = Math.sin(a) < -0.3;
      const c = pick(PALM_RAMP, Math.round((up ? 3.4 : 2) - t * 1.4 + (bayer(Math.round(x), Math.round(y)) - 0.5)));
      setPx(img, Math.round(x), Math.round(y), c);
      setPx(img, Math.round(x), Math.round(y) + 1, pick(PALM_RAMP, Math.round((up ? 2.4 : 1) - t)));
      if (s % 2 === 0) setPx(img, Math.round(x), Math.round(y) + 2, PALM_RAMP[0]);
    }
  }
  setPx(img, tx, ty + 1, hexc('#5a3a1c'));
  setPx(img, tx + 2, ty + 2, hexc('#5a3a1c'));
  outlineImg(img, 0.34);
  shadowEllipse(img, 22, 38, 8, 2.4, 70);
  return { img, ax: 20, ay: 38 };
}

export function acaciaSprite(variant: number): Sprite {
  const img = newImg(38, 32);
  const shift = (variant % 3) - 1;
  for (let y = 19; y <= 30; y++) {
    setPx(img, 18, y, TRUNK[3]);
    setPx(img, 19, y, TRUNK[1]);
  }
  setPx(img, 17, 30, TRUNK[1]);
  setPx(img, 20, 30, TRUNK[0]);
  line(img, 18, 20, 11 + shift, 13, TRUNK[2]);
  line(img, 19, 20, 27 - shift, 13, TRUNK[1]);
  line(img, 18, 19, 18 + shift, 12, TRUNK[2]);
  const blobs: Blob[] = [
    { x: 19, y: 11, r: 11, sy: 0.36 },
    { x: 10 + shift, y: 13, r: 6.5, sy: 0.4 },
    { x: 28 - shift, y: 13, r: 6.5, sy: 0.4 },
    { x: 19, y: 8, r: 6, sy: 0.5 },
  ];
  paintBlobs(img, blobs, SAVANNA_RAMP, variant + 21, 0.14, 4.6);
  outlineImg(img, 0.34);
  shadowEllipse(img, 21, 30, 10, 2.6, 70);
  return { img, ax: 18, ay: 30 };
}

export function baobabSprite(variant: number): Sprite {
  const img = newImg(34, 40);
  for (let y = 14; y <= 37; y++) {
    const t = (y - 14) / 23;
    const hw = 4.5 + 3.4 * t * t * (3 - 2 * t) + 0.6 * t;
    for (let x = Math.ceil(17 - hw); x <= Math.floor(16.99 + hw); x++) {
      const u = (x + 0.5 - 17) / hw;
      let v = 2.7 - u * 1.5 + (bayer(x, y) - 0.5) * 0.7;
      if ((x * 3 + y + variant) % 7 === 0) v -= 0.9;
      setPx(img, x, y, pick(BAOBAB, Math.round(v)));
    }
  }
  line(img, 14, 16, 9, 13, BAOBAB[1]);
  line(img, 20, 16, 25, 13, BAOBAB[1]);
  const blobs: Blob[] = [
    { x: 17, y: 10, r: 7, sy: 0.75 },
    { x: 9.5, y: 13, r: 4.6, sy: 0.8 },
    { x: 24.5, y: 13, r: 4.6, sy: 0.8 },
  ];
  paintBlobs(img, blobs, SAVANNA_RAMP, variant + 31, 0.14, 4.6);
  outlineImg(img, 0.34);
  shadowEllipse(img, 19, 37, 10, 2.8, 70);
  return { img, ax: 17, ay: 37 };
}

export function jungleTreeSprite(variant: number): Sprite {
  const rng = createRng(7700 + variant * 97);
  const img = newImg(40, 42);
  for (let y = 24; y <= 39; y++) {
    setPx(img, 19, y, TRUNK[3]);
    setPx(img, 20, y, TRUNK[2]);
    setPx(img, 21, y, TRUNK[0]);
  }
  setPx(img, 18, 39, TRUNK[1]);
  setPx(img, 22, 39, TRUNK[0]);
  const blobs: Blob[] = [{ x: 20, y: 15, r: 11.5, sy: 0.9 }];
  const k = 8;
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + rng.next() * 0.5;
    const dist = 8.5 + rng.next() * 2;
    blobs.push({ x: 20 + Math.cos(a) * dist * 1.1, y: 16 + Math.sin(a) * dist * 0.8, r: 5 + rng.next() * 1.8, sy: 0.9 });
  }
  paintBlobs(img, blobs, JUNGLE_RAMP, variant + 41, 0.16, 5.4);
  for (let i = 0; i < 3; i++) {
    const vx = 10 + Math.floor(rng.next() * 20);
    let vy = 24;
    while (vy > 8 && img.px[vy * img.w + vx] === 0) vy--;
    const len = 4 + Math.floor(rng.next() * 4);
    for (let j = 1; j <= len; j++) setPx(img, vx, vy + j, JUNGLE_RAMP[j % 2 ? 2 : 3]);
  }
  if (variant % 2 === 1) {
    for (let i = 0; i < 3; i++) setPx(img, 12 + Math.floor(rng.next() * 16), 8 + Math.floor(rng.next() * 12), hexc('#e0453a'));
  }
  outlineImg(img, 0.34);
  shadowEllipse(img, 22, 39, 11, 3, 70);
  return { img, ax: 20, ay: 39 };
}

export function spruceSprite(variant: number, snowy: boolean): Sprite {
  const img = newImg(24, 46);
  const cx = 12;
  for (let y = 38; y < 44; y++) {
    setPx(img, 11, y, TRUNK[2]);
    setPx(img, 12, y, TRUNK[1]);
  }
  const tiers = 5;
  for (let i = tiers - 1; i >= 0; i--) {
    const topY = 2 + Math.round(i * 7.4);
    const h = 9 + i;
    const hwBase = 3 + i * 1.6;
    for (let y = topY; y < topY + h; y++) {
      const t = (y - topY) / (h - 1);
      const hw = 0.7 + (hwBase - 0.7) * t;
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw - 1); x++) {
        const u = (x + 0.5 - cx) / hw;
        let v = 2.3 - u * 1.4 - t * 0.5 + (bayer(x, y) - 0.5) * 0.8;
        if (hash01(x + variant, y) < 0.1) v -= 1;
        let c = pick(SPRUCE_RAMP, Math.round(v));
        if (snowy && t < 0.45 - Math.abs(u) * 0.25) c = pick(SNOW_RAMP, Math.round(3 - u * 1.2 + (bayer(x, y) - 0.5)));
        setPx(img, x, y, c);
      }
    }
  }
  outlineImg(img, 0.34);
  shadowEllipse(img, 14, 43, 8, 2.4, 70);
  return { img, ax: 12, ay: 43 };
}

// small, stunted trees of the cold, dry plains
export function tundraTreeSprite(variant: number): Sprite {
  const img = newImg(18, 24);
  const cx = 9;
  for (let y = 18; y < 22; y++) setPx(img, 9, y, TRUNK[1]);
  for (let i = 2; i >= 0; i--) {
    const topY = 3 + i * 5;
    const h = 6 + i;
    const hwBase = 2.4 + i * 1.5;
    for (let y = topY; y < topY + h; y++) {
      const t = (y - topY) / (h - 1);
      const hw = 0.6 + (hwBase - 0.6) * t;
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw - 1); x++) {
        const u = (x + 0.5 - cx) / hw;
        let v = 2.0 - u * 1.2 + (bayer(x, y) - 0.5) * 0.8;
        if (hash01(x + variant, y) < 0.12) v -= 1;
        let c = pick(SPRUCE_RAMP, Math.round(v));
        if (t < 0.55 - Math.abs(u) * 0.3) c = pick(FROST, Math.round(3.4 - u + (bayer(x, y) - 0.5)));
        setPx(img, x, y, c);
      }
    }
  }
  outlineImg(img, 0.4);
  shadowEllipse(img, 11, 21, 5, 1.8, 60);
  return { img, ax: 9, ay: 21 };
}

export function frostShrubSprite(variant: number): Sprite {
  const img = newImg(18, 14);
  const blobs: Blob[] = [
    { x: 9, y: 8, r: 5.2, sy: 0.7 },
    { x: 5, y: 9, r: 3.4, sy: 0.7 },
    { x: 13, y: 9, r: 3.4, sy: 0.7 },
  ];
  paintBlobs(img, blobs, FROST, variant + 51, 0.12, 4.2);
  outlineImg(img, 0.4);
  shadowEllipse(img, 11, 12, 6, 1.8, 60);
  return { img, ax: 9, ay: 11 };
}

export function dryShrubSprite(variant: number): Sprite {
  const img = newImg(16, 14);
  const rng = createRng(7900 + variant * 29);
  for (let i = 0; i < 6; i++) {
    const tipX = 2 + Math.floor(rng.next() * 12);
    const tipY = 2 + Math.floor(rng.next() * 5);
    line(img, 8, 11, tipX, tipY, SHRUB[1 + (i % 3)]);
    if (rng.next() < 0.6) setPx(img, tipX, tipY - 1, SHRUB[3]);
  }
  outlineImg(img, 0.4);
  shadowEllipse(img, 9, 12, 5, 1.6, 55);
  return { img, ax: 8, ay: 11 };
}

export function deadTreeSprite(variant: number): Sprite {
  const img = newImg(28, 34);
  for (let y = 12; y <= 32; y++) {
    const w = y < 20 ? 2 : 3;
    for (let i = 0; i < w; i++) setPx(img, 13 + i, y, DEAD[i === 0 ? 3 : i === w - 1 ? 0 : 2]);
  }
  const reach = 6 + (variant % 3);
  line(img, 14, 19, 14 - reach, 9, DEAD[1]);
  line(img, 14, 15, 14 + reach, 6 + (variant % 2) * 2, DEAD[2]);
  line(img, 14, 12, 13 + (variant % 3) - 1, 3, DEAD[1]);
  line(img, 13, 24, 7, 19, DEAD[1]);
  line(img, 16, 22, 22, 17, DEAD[2]);
  outlineImg(img, 0.4);
  shadowEllipse(img, 16, 32, 7, 2.2, 60);
  return { img, ax: 14, ay: 32 };
}
