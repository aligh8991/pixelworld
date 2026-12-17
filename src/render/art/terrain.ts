import { T, B, TILE, CHUNK, KINGDOM_COLORS } from '../../shared/constants';
import type { TileArrays } from '../../shared/protocol';
import { createNoise, fbm } from '../../sim/noise';
import { ramp, pick, bayer, hash2, hash01, hexc, mix, rgba, WHITE } from './color';

export const PX = CHUNK * TILE;

const RAMPS: number[][] = [
  ramp(['#1f4c8c', '#255a99', '#2c63a6', '#3570b4', '#4280c2']),
  ramp(['#2a72b0', '#3280be', '#3f93cf', '#4da1dc', '#66b6ea']),
  ramp(['#c4a56a', '#d6ba7c', '#ecd49b', '#f6e3b0', '#fff0c4']),
  ramp(['#4f8f3f', '#69a94a', '#86bd54', '#9bd065', '#b4e07a']),
  ramp(['#366b36', '#47843f', '#5a9a45', '#6aab4f', '#7bb85a']),
  // hills: sage green, cooler and greyer than the meadow so a hill reads as its own kind of ground
  ramp(['#566a4a', '#6c8258', '#849a6a', '#9cb27e', '#b4c894']),
  // mountains: light blue-grey slate on top, so the dark cliff face under it stands out
  ramp(['#4a4e63', '#5f647d', '#767c96', '#9097b0', '#aab1c8']),
  ramp(['#aab9d4', '#c4d1e6', '#dde6f2', '#eef3f9', '#ffffff']),
  ramp(['#44563a', '#566b46', '#667d4a', '#76905a', '#88a46a']),
  // lava: one colour, a glowing orange, in a few close shades (it glows at night, see LIGHT.LAVA in chunk.ts)
  ramp(['#b8420c', '#d85a10', '#ee7418', '#ff9226', '#ffb24a']),
  // desert
  ramp(['#c9a25e', '#dab875', '#e8cb8a', '#f3dc9f', '#fdebb8']),
  // savanna
  ramp(['#8a8236', '#a39a40', '#bcb14e', '#d1c563', '#e4d97d']),
  // jungle
  ramp(['#14502a', '#1d6a32', '#278439', '#34a044', '#4cbd58']),
  // taiga
  ramp(['#2b5646', '#376b56', '#468266', '#5b9a7a', '#7bb391']),
  // tundra
  ramp(['#68745c', '#7b886c', '#8f9c7f', '#a5b293', '#bcc8aa']),
  // autumn forest
  ramp(['#6e5420', '#8a6a26', '#a8822e', '#c49c3c', '#dab654']),
];
const LEAVES = ramp(['#c8452a', '#e0702a', '#e8a030', '#b83a22']);
const FOAM = hexc('#f4fcff');
// the pale water next to a beach, lightest at the shore
const SHALLOW = ramp(['#4fb0d4', '#6cc4de', '#8fd6e8', '#b3e6f0']);
const DEEP_TINT = hexc('#0f3a6e');
const POOL = hexc('#4f8f8a');
const SOIL = ramp(['#5a3a22', '#744c2c', '#8c6038', '#a8784a']);
const CROP_GREEN = ramp(['#3f7a2e', '#5fa03a', '#8cc63f', '#b4e05a']);
const CROP_GOLD = ramp(['#a87a1e', '#d4a52f', '#f2d35a', '#ffe98a']);

// The cliff faces under hills and mountains, from the darkest foot (0) to the lit lip at the top (3).
const HILL_FACE = ramp(['#3e3226', '#54442f', '#6c5839', '#8a7248']);
const ROCK_FACE = ramp(['#262a3a', '#343950', '#454b66', '#5b6285']);
// How high each step of ground stands above the meadow, in pixels: hills 4, mountains 15 (so 11 above hills). A tile is 16 pixels, so the tallest wall stays inside the tile row below.
const LEVEL_PX = [0, 4, 15];
const MAX_WALL = 15;

const TH = [0, 0.08, 0.18, 0.3, 0.34, 0.5, 0.95, 0.42, 0.26, 0.8, 0.3, 0.3, 0.34, 0.36, 0.36, 0.34];

let T1: Float32Array | null = null;
let T2: Float32Array | null = null;

function makeTex(w: number, h: number, seed: number, scale: number): Float32Array {
  const n = createNoise(seed);
  const f = (x: number, y: number): number => (fbm(n, x / scale, y / scale, 4) + 1) / 2;
  const out = new Float32Array(w * h);
  let lo = 1;
  let hi = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const fx = x / w;
      const fy = y / h;
      const v = f(x, y) * (1 - fx) * (1 - fy) + f(x - w, y) * fx * (1 - fy) + f(x, y - h) * (1 - fx) * fy + f(x - w, y - h) * fx * fy;
      out[y * w + x] = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo + 1e-6);
  return out;
}

function ensureTex(): void {
  if (!T1) {
    T1 = makeTex(128, 128, 1101, 22);
    T2 = makeTex(127, 113, 2203, 9);
  }
}

function clampi(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

// a colour between the shades of a ramp, so there are no steps: v 0 is the first shade and 4 the last
function lerpRamp(r: number[], v: number): number {
  const c = v < 0 ? 0 : v > r.length - 1 ? r.length - 1 : v;
  const i = Math.floor(c);
  return i >= r.length - 1 ? r[r.length - 1] : mix(r[i], r[i + 1], c - i);
}

// distance in tiles from every tile of a square grid to the nearest tile of the wanted kind (two-pass chamfer)
function chamfer(gt: Uint8Array, S: number, wanted: (t: number) => boolean): Float32Array {
  const d = new Float32Array(S * S);
  for (let i = 0; i < d.length; i++) d[i] = wanted(gt[i]) ? 0 : 99;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) {
        v = Math.min(v, d[i - S] + 1);
        if (x > 0) v = Math.min(v, d[i - S - 1] + 1.414);
        if (x < S - 1) v = Math.min(v, d[i - S + 1] + 1.414);
      }
      d[i] = v;
    }
  }
  for (let y = S - 1; y >= 0; y--) {
    for (let x = S - 1; x >= 0; x--) {
      const i = y * S + x;
      let v = d[i];
      if (x < S - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < S - 1) {
        v = Math.min(v, d[i + S] + 1);
        if (x < S - 1) v = Math.min(v, d[i + S + 1] + 1.414);
        if (x > 0) v = Math.min(v, d[i + S - 1] + 1.414);
      }
      d[i] = v;
    }
  }
  return d;
}

interface Fields {
  gx0: number;
  gy0: number;
  S: number;
  toLand: Float32Array | null;
  toWater: Float32Array | null;
  toLava: Float32Array | null;
}

// how far each point is from land, from the sea and from lava, in tiles, around one chunk (a coast line sits at 0.5)
function makeFields(type: Uint8Array, n: number, cx: number, cy: number, wantLand: boolean): Fields {
  const M = 5;
  const S = CHUNK + 2 * M;
  const gx0 = cx * CHUNK - M;
  const gy0 = cy * CHUNK - M;
  const gt = new Uint8Array(S * S);
  let anyWater = false;
  let anyLand = false;
  let anyLava = false;
  for (let gy = 0; gy < S; gy++) {
    for (let gx = 0; gx < S; gx++) {
      const tt = type[clampi(gy0 + gy, 0, n - 1) * n + clampi(gx0 + gx, 0, n - 1)];
      gt[gy * S + gx] = tt;
      if (tt <= T.OCEAN) anyWater = true;
      else anyLand = true;
      if (tt === T.LAVA) anyLava = true;
    }
  }
  const both = anyWater && anyLand;
  return {
    gx0,
    gy0,
    S,
    toLand: both && wantLand ? chamfer(gt, S, (tt) => tt > T.OCEAN) : null,
    toWater: both && !wantLand ? chamfer(gt, S, (tt) => tt <= T.OCEAN) : null,
    toLava: anyLava && !wantLand ? chamfer(gt, S, (tt) => tt === T.LAVA) : null,
  };
}

function sampleField(f: Float32Array, fl: Fields, X: number, Y: number): number {
  const S = fl.S;
  const u = (X - 8) / TILE - fl.gx0;
  const v = (Y - 8) / TILE - fl.gy0;
  const i0 = Math.floor(u);
  const j0 = Math.floor(v);
  const fx = u - i0;
  const fy = v - j0;
  const a = clampi(i0, 0, S - 1);
  const b = clampi(i0 + 1, 0, S - 1);
  const c = clampi(j0, 0, S - 1);
  const d = clampi(j0 + 1, 0, S - 1);
  return f[c * S + a] * (1 - fx) * (1 - fy) + f[c * S + b] * fx * (1 - fy) + f[d * S + a] * (1 - fx) * fy + f[d * S + b] * fx * fy;
}

export function terrainHeight(type: number): number {
  return TH[type];
}

// How high a tile stands: 0 low ground, 1 hills, 2 mountains. Lava always sits up on a mountain. Snow keeps the height of the ground it lies on: the world generator marks snow on a mountain top with a 1
// in bvar (bvar is not used for ground with no building), snow painted on a mountain or a hill gets a 1 or a 2 (see setTerrain in sim/step.ts), and snow right next to bare mountain counts too (older worlds).
// Without this the snow and the lava of a mountain top would be low ground with a cliff face round it, a hollow in the mountain.
function levelOfTile(tiles: TileArrays, idx: number): number {
  const tt = tiles.type[idx];
  if (tt === T.MOUNTAIN || tt === T.LAVA) return 2;
  if (tt === T.HILLS) return 1;
  if (tt === T.SNOW) {
    const mark = tiles.bvar[idx];
    if (mark === 1) return 2;
    if (mark === 2) return 1;
    const n = tiles.size;
    const x = idx % n;
    if ((x > 0 && tiles.type[idx - 1] === T.MOUNTAIN) || (x < n - 1 && tiles.type[idx + 1] === T.MOUNTAIN) || (idx >= n && tiles.type[idx - n] === T.MOUNTAIN) || (idx < n * (n - 1) && tiles.type[idx + n] === T.MOUNTAIN)) return 2;
  }
  return 0;
}

// paints the terrain of one chunk (PX x PX pixels) into out
export function paintTerrain(tiles: TileArrays, cx: number, cy: number, kmeta: Int8Array, out: Uint32Array): void {
  ensureTex();
  const t1 = T1 as Float32Array;
  const t2 = T2 as Float32Array;
  const n = tiles.size;
  const { type, bld, bvar, owner } = tiles;
  const W = n * TILE;
  const ox = cx * PX;
  const oy = cy * PX;

  const tileAt = (X: number, Y: number): number => type[clampi(Y >> 4, 0, n - 1) * n + clampi(X >> 4, 0, n - 1)];
  const lvlAt = (X: number, Y: number): number => levelOfTile(tiles, clampi(Y >> 4, 0, n - 1) * n + clampi(X >> 4, 0, n - 1));
  // the height used for the shading of the ground: a high tile (mountain, lava, mountain snow) is as tall as a mountain, a tile of hill height as tall as a hill
  const thAtIdx = (idx: number): number => {
    const lv = levelOfTile(tiles, idx);
    return lv === 2 ? TH[T.MOUNTAIN] : lv === 1 ? TH[T.HILLS] : TH[type[idx]];
  };
  const heightAt = (X: number, Y: number): number => {
    const u = (X - 8) / TILE;
    const v = (Y - 8) / TILE;
    const i0 = Math.floor(u);
    const j0 = Math.floor(v);
    const fx = u - i0;
    const fy = v - j0;
    const a = thAtIdx(clampi(j0, 0, n - 1) * n + clampi(i0, 0, n - 1));
    const b = thAtIdx(clampi(j0, 0, n - 1) * n + clampi(i0 + 1, 0, n - 1));
    const c = thAtIdx(clampi(j0 + 1, 0, n - 1) * n + clampi(i0, 0, n - 1));
    const d = thAtIdx(clampi(j0 + 1, 0, n - 1) * n + clampi(i0 + 1, 0, n - 1));
    const h = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
    const s = t2[(Y % 113) * 127 + (X % 127)];
    return h + (s - 0.5) * 0.1 * clampi((h - 0.3) * 4, 0, 1);
  };

  const hw = PX + 2;
  // Chunks with no high ground skip the height work. A cliff face reaches up to 15 pixels below its ground, which stays inside the tile row below, so one tile of margin is enough.
  let needHeight = false;
  for (let ty = Math.max(0, cy * CHUNK - 1); ty <= Math.min(n - 1, cy * CHUNK + CHUNK) && !needHeight; ty++) {
    for (let tx = Math.max(0, cx * CHUNK - 1); tx <= Math.min(n - 1, cx * CHUNK + CHUNK); tx++) {
      if (levelOfTile(tiles, ty * n + tx) > 0) {
        needHeight = true;
        break;
      }
    }
  }
  // the sea and lava are not painted here: they are animated and painted by paintLiquid, underneath the land
  const fl = makeFields(type, n, cx, cy, false);
  const toWater = fl.toWater;
  const toLava = fl.toLava;
  const sample = (f: Float32Array, X: number, Y: number): number => sampleField(f, fl, X, Y);

  const hbuf = new Float32Array(needHeight ? hw * hw : 1);
  if (needHeight) {
    for (let y = 0; y < hw; y++) {
      for (let x = 0; x < hw; x++) {
        const X = clampi(ox + x - 1, 0, W - 1);
        const Y = clampi(oy + y - 1, 0, W - 1);
        hbuf[y * hw + x] = heightAt(X, Y);
      }
    }
  }

  for (let py = 0; py < PX; py++) {
    for (let px = 0; px < PX; px++) {
      const X = ox + px;
      const Y = oy + py;
      const o = py * PX + px;
      if (X >= W || Y >= W) {
        out[o] = 0;
        continue;
      }
      const s1 = t1[((Y & 127) << 7) | (X & 127)];
      const s2 = t2[(Y % 113) * 127 + (X % 127)];
      const s3 = t2[((Y + 31) % 113) * 127 + ((X + 57) % 127)];
      const wx = clampi(Math.round(X + (s2 - 0.5) * 12), 0, W - 1);
      const wy = clampi(Math.round(Y + (s3 - 0.5) * 12), 0, W - 1);
      let t = tileAt(wx, wy);
      const wx2 = clampi(Math.round(X + (s3 - 0.5) * 22), 0, W - 1);
      const wy2 = clampi(Math.round(Y + (s2 - 0.5) * 22), 0, W - 1);
      const t3 = tileAt(wx2, wy2);
      if (t3 !== t && ((X + Y) & 1) === 0) t = t3;

      const tx = X >> 4;
      const ty = Y >> 4;
      const tIdx = ty * n + tx;
      const b = bld[tIdx];
      if (b === B.FARM) {
        const lx = X & 15;
        const ly = Y & 15;
        if (lx < 1 || ly < 1 || lx > 14 || ly > 14) {
          out[o] = SOIL[0];
        } else if ((ly & 3) < 2) {
          const pal = bvar[tIdx] === 1 ? CROP_GOLD : CROP_GREEN;
          const k = (hash2(X, Y) & 7) === 0 ? 3 : (ly & 3) === 0 ? 2 : 1;
          out[o] = pal[clampi(k - ((lx >> 1) & 1), 0, 3)];
        } else {
          out[o] = SOIL[1 + (bayer(X, Y) > 0.6 ? 1 : 0)];
        }
        continue;
      }

      // The cliff face: hills and mountains stand up from the ground. A pixel of lower ground that has higher ground just above it (up to 4 pixels for hills, 15 for mountains) is part of the wall.
      // The wall is lit at the top and dark at the foot, with streaks running down it. It also covers the sea and the beach below a mountain.
      const own = lvlAt(wx, wy);
      if (needHeight && own < 2) {
        let wall = false;
        for (let d = 1; d <= MAX_WALL; d++) {
          const above = lvlAt(wx, wy - d);
          if (above > own && d <= LEVEL_PX[above] - LEVEL_PX[own]) {
            const height = LEVEL_PX[above] - LEVEL_PX[own];
            let k = d === 1 ? 3 : d >= height ? 0 : d * 2 <= height ? 2 : 1;
            if (((X + Math.floor(s1 * 5)) % 5) === 0) k = Math.max(0, k - 1);
            if (k < 3 && bayer(X, Y) > 0.88) k = Math.min(3, k + 1);
            out[o] = (above === 2 ? ROCK_FACE : HILL_FACE)[k];
            wall = true;
            break;
          }
        }
        if (wall) continue;
      }

      if (t <= T.OCEAN || t === T.LAVA) {
        out[o] = 0;
        continue;
      }

      const hi = (py + 1) * hw + (px + 1);
      const lit = needHeight ? (hbuf[hi + hw + 1] - hbuf[hi - hw - 1]) * 9 : 0;
      let v = 2 + lit * 1.6 + (s1 - 0.5) * 1.5 + (bayer(X, Y) - 0.5) * 0.9;
      // the top edge of high ground catches the light
      if (needHeight && own > 0 && lvlAt(wx, wy - 2) < own) v += 1.1;
      const r = hash01(X, Y);
      let color = 0;

      if (t === T.GRASS) {
        if (s2 > 0.66) v -= 1.1;
        if (s1 > 0.78) v += 0.5;
        color = pick(RAMPS[3], Math.round(v));
      } else if (t === T.FOREST) {
        if (s2 > 0.6) v -= 1;
        color = pick(RAMPS[4], Math.round(v));
      } else if (t === T.SAND) {
        if ((Y + Math.floor(s1 * 7)) % 6 === 0) v -= 0.8;
        color = pick(RAMPS[2], Math.round(v + 0.2));
      } else if (t === T.HILLS) {
        // grassy tufts and bare patches give the sage ground some texture
        if (s2 > 0.62 && ((X + Y) & 3) < 2) v -= 0.9;
        if (s1 > 0.74 && ((X >> 1) + (Y >> 1)) % 2 === 0) v += 0.6;
        color = pick(RAMPS[5], Math.round(v));
      } else if (t === T.MOUNTAIN) {
        if ((X * 2 + Y + Math.floor(s1 * 9)) % 11 === 0) v -= 1.2;
        color = pick(RAMPS[6], Math.round(v));
        const hgt = needHeight ? hbuf[hi] : 0.95;
        // thin dark cracks follow the contour lines of the noise
        if (Math.abs(s1 - 0.5) < 0.012 || (s1 > 0.38 && Math.abs(s2 - 0.55) < 0.016)) color = RAMPS[6][0];
        const sn = t1[(((Y + 53) & 127) << 7) | ((X + 29) & 127)];
        const mossy = s2 * 0.8 + (0.97 - hgt) * 3;
        if (sn > 0.66) {
          color = pick(RAMPS[7], Math.round(2.4 + lit * 1.1 + (bayer(X, Y) - 0.5) * 0.9));
        } else if (sn > 0.62 && bayer(X, Y) > 0.5) {
          color = RAMPS[7][1];
        } else if (mossy > 0.85 && s1 < 0.62) {
          color = pick(RAMPS[4], Math.round(1 + lit * 0.8 + (bayer(X, Y) - 0.5) * 1.2 + (s1 - 0.5)));
        }
      } else if (t === T.DESERT) {
        // slanting dune ridges
        if ((X + Y * 2 + Math.floor(s1 * 11)) % 9 < 2) v -= 1.0;
        if (s2 > 0.7 && ((X >> 1) + (Y >> 1)) % 2 === 0) v += 0.5;
        color = pick(RAMPS[10], Math.round(v));
        if (r < 0.004) color = RAMPS[10][0];
      } else if (t === T.SAVANNA) {
        if (s2 > 0.64) v -= 1;
        if (s1 > 0.75) v += 0.6;
        color = pick(RAMPS[11], Math.round(v));
        if (r < 0.012) color = RAMPS[11][0];
      } else if (t === T.JUNGLE) {
        if (s2 > 0.55) v -= 1.2;
        if (s1 < 0.3) v -= 0.5;
        color = pick(RAMPS[12], Math.round(v));
        if (r < 0.01) color = RAMPS[12][4];
      } else if (t === T.TAIGA) {
        if (s2 > 0.6) v -= 1;
        color = pick(RAMPS[13], Math.round(v));
        if (s2 > 0.76 && ((X + Y) & 1) === 0) color = RAMPS[7][1];
      } else if (t === T.TUNDRA) {
        if ((X * 3 + Y + Math.floor(s1 * 7)) % 13 === 0) v -= 1;
        color = pick(RAMPS[14], Math.round(v));
        if (s2 > 0.68) color = mix(color, RAMPS[7][2], 0.55);
      } else if (t === T.AUTUMN) {
        if (s2 > 0.6) v -= 1;
        color = pick(RAMPS[15], Math.round(v));
        if (r < 0.03) color = LEAVES[hash2(X >> 1, Y >> 1) & 3];
      } else if (t === T.SNOW) {
        if (s2 > 0.7) v -= 0.8;
        color = pick(RAMPS[7], Math.round(v + 0.5));
        if (r < 0.01) color = WHITE;
      } else if (t === T.SWAMP) {
        color = pick(RAMPS[8], Math.round(v));
        if (s2 > 0.7 && s1 > 0.45) color = mix(POOL, pick(RAMPS[8], 0), bayer(X, Y) * 0.5);
      } else {
        color = pick(RAMPS[3], Math.round(v));
      }

      if (t > T.OCEAN && t !== T.LAVA) {
        if (toWater && t !== T.SNOW) {
          // a beach along every coast: wet sand at the water, dry sand a little further in
          const dw = sample(toWater, wx, wy) + (s1 - 0.5) * 0.3 + (bayer(X, Y) - 0.5) * 0.2;
          if (dw < 1.0) {
            color = dw < 0.72 ? pick(RAMPS[2], 1 + (bayer(X, Y) > 0.7 ? 1 : 0)) : pick(RAMPS[2], Math.round(2.3 + (s1 - 0.5) * 1.5 + (bayer(X, Y) - 0.5) * 0.8));
          } else if (t === T.SAND && dw < 1.5) {
            color = pick(RAMPS[2], 3);
          }
        }
        if (toLava) {
          // ground near lava glows and is scorched, with a few embers
          const dl = sample(toLava, wx, wy);
          if (dl < 1.7) {
            const k = clampi((1.7 - dl) / 1.2, 0, 1);
            color = mix(color, dl < 1.0 ? RAMPS[9][1] : RAMPS[9][2], 0.4 * k);
            if (r < 0.012 * k) color = RAMPS[9][4];
          }
        }
      }

      const ow = owner[tIdx];
      if (ow >= 0 && t > T.OCEAN) {
        const kc = hexc(KINGDOM_COLORS[(kmeta[ow * 2] || 0) % KINGDOM_COLORS.length]);
        color = mix(color, kc, 0.2);
        const lx = X & 15;
        const ly = Y & 15;
        let edge = false;
        if (lx < 2 && (tx === 0 || owner[tIdx - 1] !== ow)) edge = true;
        if (lx > 13 && (tx === n - 1 || owner[tIdx + 1] !== ow)) edge = true;
        if (ly < 2 && (ty === 0 || owner[tIdx - n] !== ow)) edge = true;
        if (ly > 13 && (ty === n - 1 || owner[tIdx + n] !== ow)) edge = true;
        if (edge) color = mix(color, kc, 0.85);
      }
      out[o] = color;
    }
  }
}

// the sea and lava are painted at half size, once for each animation frame
export const LIQ_FRAMES = 3;
const LQ = PX / 2;

function hasLiquidNear(type: Uint8Array, n: number, cx: number, cy: number): boolean {
  for (let ty = Math.max(0, cy * CHUNK - 1); ty <= Math.min(n - 1, cy * CHUNK + CHUNK); ty++) {
    for (let tx = Math.max(0, cx * CHUNK - 1); tx <= Math.min(n - 1, cx * CHUNK + CHUNK); tx++) {
      const tt = type[ty * n + tx];
      if (tt <= T.OCEAN || tt === T.LAVA) return true;
    }
  }
  return false;
}

// the colour of the sea at a distance from the shore (in tiles): foam fading into pale water, which fades step by step (without steps in the picture) into the open sea;
// dk (0 to 1) darkens the open sea for deep water and drift (0 to 1) lightens or darkens it a very little
function seaColor(ds: number, dk: number, drift: number): number {
  let open = mix(RAMPS[1][2], DEEP_TINT, dk * 0.55);
  const tint = (drift - 0.5) * 0.12;
  open = tint > 0 ? mix(open, WHITE, tint) : mix(open, DEEP_TINT, -tint);
  if (ds >= 4.6) return open;
  if (ds < 0.75) return mix(FOAM, SHALLOW[3], smoothstep(0.3, 0.75, ds));
  if (ds < 1.5) return mix(SHALLOW[3], SHALLOW[2], smoothstep(0.75, 1.5, ds));
  if (ds < 2.3) return mix(SHALLOW[2], SHALLOW[1], smoothstep(1.5, 2.3, ds));
  if (ds < 3.1) return mix(SHALLOW[1], SHALLOW[0], smoothstep(2.3, 3.1, ds));
  return mix(SHALLOW[0], open, smoothstep(3.1, 4.6, ds));
}

// Fills one half-size buffer per animation frame with the water and lava of a chunk. Returns false when the chunk has neither.
// Ground is painted as sea too, so there is never a hole where the land layer above it is see-through.
// The sea is as smooth as it can be: no dots, no dithering and no steps. The colour changes gradually from the foam on the coast through the pale shallows into the open sea,
// deep water is a softer, darker blue, and very wide faint patches drift slowly from frame to frame. The lava is one orange in close shades, blended smoothly, drifting the same way.
export function paintLiquid(tiles: TileArrays, cx: number, cy: number, outs: Uint32Array[]): boolean {
  const n = tiles.size;
  const type = tiles.type;
  if (!hasLiquidNear(type, n, cx, cy)) return false;
  ensureTex();
  const t1 = T1 as Float32Array;
  const t2 = T2 as Float32Array;
  const W = n * TILE;
  const fl = makeFields(type, n, cx, cy, true);
  const toLand = fl.toLand;
  const tileAt = (X: number, Y: number): number => type[clampi(Y >> 4, 0, n - 1) * n + clampi(X >> 4, 0, n - 1)];
  const deepAt = (X: number, Y: number): number => (tileAt(clampi(X, 0, W - 1), clampi(Y, 0, W - 1)) === T.DEEP ? 1 : 0);

  for (let by = 0; by < LQ; by++) {
    for (let bx = 0; bx < LQ; bx++) {
      const o = by * LQ + bx;
      const X = cx * PX + bx * 2;
      const Y = cy * PX + by * 2;
      if (X >= W || Y >= W) {
        for (let k = 0; k < LIQ_FRAMES; k++) outs[k][o] = 0;
        continue;
      }
      // lava wins over water if any of the four pixels of this block is lava
      let lava = false;
      let wxs = X;
      let wys = Y;
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++) {
          const PXX = Math.min(X + i, W - 1);
          const PYY = Math.min(Y + j, W - 1);
          const q2 = t2[(PYY % 113) * 127 + (PXX % 127)];
          const q3 = t2[((PYY + 31) % 113) * 127 + ((PXX + 57) % 127)];
          const qx = clampi(Math.round(PXX + (q2 - 0.5) * 12), 0, W - 1);
          const qy = clampi(Math.round(PYY + (q3 - 0.5) * 12), 0, W - 1);
          let tq = tileAt(qx, qy);
          const qx2 = clampi(Math.round(PXX + (q3 - 0.5) * 22), 0, W - 1);
          const qy2 = clampi(Math.round(PYY + (q2 - 0.5) * 22), 0, W - 1);
          const tq3 = tileAt(qx2, qy2);
          if (tq3 !== tq && ((PXX + PYY) & 1) === 0) tq = tq3;
          if (tq === T.LAVA) lava = true;
          if (i === 0 && j === 0) {
            wxs = qx;
            wys = qy;
          }
        }
      }
      const s1 = t1[((Y & 127) << 7) | (X & 127)];
      if (lava) {
        for (let k = 0; k < LIQ_FRAMES; k++) {
          // wide soft patches of the one orange, drifting a little each frame
          const f1 = t1[((Y & 127) << 7) | ((X + k * 2) & 127)];
          outs[k][o] = lerpRamp(RAMPS[9], 2 + (f1 - 0.5) * 2.6);
        }
        continue;
      }
      const ds0 = toLand ? sampleField(toLand, fl, wxs, wys) + (s1 - 0.5) * 0.3 : 99;
      // deep water fades in and out over a few tiles instead of ending on a line: the average of five samples round the block
      const dk = (2 * deepAt(wxs, wys) + deepAt(wxs - 8, wys) + deepAt(wxs + 8, wys) + deepAt(wxs, wys - 8) + deepAt(wxs, wys + 8)) / 6;
      for (let k = 0; k < LIQ_FRAMES; k++) {
        const drift = t1[((Y & 127) << 7) | ((X + k * 2) & 127)];
        // the shore bands breathe in and out a little from frame to frame
        outs[k][o] = seaColor(ds0 + (k - 1) * 0.07, dk, drift);
      }
    }
  }
  return true;
}

export function terrainSwatch(type: number): Uint32Array;
export function terrainSwatch(type: number, size: number): Uint32Array;
export function terrainSwatch(type: number, size?: number): Uint32Array {
  const s = size === undefined ? 16 : size;
  const out = new Uint32Array(s * s);
  const r = RAMPS[type];
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) out[y * s + x] = pick(r, Math.round(2 + (bayer(x, y) - 0.5) * 1.6 + (hash01(x, y) - 0.5)));
  return out;
}

export function terrainBaseColor(type: number): number {
  return RAMPS[type][2];
}

export { rgba };
