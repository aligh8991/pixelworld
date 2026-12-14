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
  ramp(['#7d7040', '#968748', '#a99a5c', '#bcad6c', '#d0c282']),
  ramp(['#4a4658', '#5f5a6c', '#78738a', '#928da0', '#b0abbb']),
  ramp(['#aab9d4', '#c4d1e6', '#dde6f2', '#eef3f9', '#ffffff']),
  ramp(['#44563a', '#566b46', '#667d4a', '#76905a', '#88a46a']),
  ramp(['#7a1f10', '#b83a14', '#e8541c', '#ff8a22', '#ffcf3a']),
];
const FOAM = hexc('#f4fcff');
const FLOWERS = [hexc('#fff3b0'), hexc('#f7a6c6'), hexc('#ffffff'), hexc('#ffc46b')];
const POOL = hexc('#4f8f8a');
const SOIL = ramp(['#5a3a22', '#744c2c', '#8c6038', '#a8784a']);
const CROP_GREEN = ramp(['#3f7a2e', '#5fa03a', '#8cc63f', '#b4e05a']);
const CROP_GOLD = ramp(['#a87a1e', '#d4a52f', '#f2d35a', '#ffe98a']);

const TH = [0, 0.08, 0.18, 0.3, 0.34, 0.5, 0.95, 0.42, 0.26, 0.8];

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

export function terrainHeight(type: number): number {
  return TH[type];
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
  const heightAt = (X: number, Y: number): number => {
    const u = (X - 8) / TILE;
    const v = (Y - 8) / TILE;
    const i0 = Math.floor(u);
    const j0 = Math.floor(v);
    const fx = u - i0;
    const fy = v - j0;
    const a = TH[type[clampi(j0, 0, n - 1) * n + clampi(i0, 0, n - 1)]];
    const b = TH[type[clampi(j0, 0, n - 1) * n + clampi(i0 + 1, 0, n - 1)]];
    const c = TH[type[clampi(j0 + 1, 0, n - 1) * n + clampi(i0, 0, n - 1)]];
    const d = TH[type[clampi(j0 + 1, 0, n - 1) * n + clampi(i0 + 1, 0, n - 1)]];
    const h = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
    const s = t2[(Y % 113) * 127 + (X % 127)];
    return h + (s - 0.5) * 0.1 * clampi((h - 0.3) * 4, 0, 1);
  };

  const hw = PX + 2;
  let needHeight = false;
  for (let ty = Math.max(0, cy * CHUNK - 1); ty <= Math.min(n - 1, cy * CHUNK + CHUNK) && !needHeight; ty++) {
    for (let tx = Math.max(0, cx * CHUNK - 1); tx <= Math.min(n - 1, cx * CHUNK + CHUNK); tx++) {
      const tt = type[ty * n + tx];
      if (tt === T.HILLS || tt === T.MOUNTAIN || tt === T.LAVA) {
        needHeight = true;
        break;
      }
    }
  }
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

      const hi = (py + 1) * hw + (px + 1);
      const lit = needHeight ? (hbuf[hi + hw + 1] - hbuf[hi - hw - 1]) * 9 : 0;
      let v = 2 + lit * 1.6 + (s1 - 0.5) * 1.5 + (bayer(X, Y) - 0.5) * 0.9;
      const r = hash01(X, Y);
      let color = 0;

      if (t === T.DEEP || t === T.OCEAN) {
        v = 2 + (s1 - 0.5) * 1.2 + (bayer(X, Y) - 0.5) * 0.8;
        if (s2 > 0.7 && ((X >> 1) + (Y >> 1)) % 2 === 0) v += 1;
        let d = 99;
        const tx0 = clampi(tx, 0, n - 1);
        const ty0 = clampi(ty, 0, n - 1);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx0 + dx;
            const ny = ty0 + dy;
            if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
            if (type[ny * n + nx] <= T.OCEAN) continue;
            const rx0 = nx * TILE;
            const ry0 = ny * TILE;
            const ddx = Math.max(rx0 - wx, 0, wx - (rx0 + TILE - 1));
            const ddy = Math.max(ry0 - wy, 0, wy - (ry0 + TILE - 1));
            const dd = Math.hypot(ddx, ddy);
            if (dd < d) d = dd;
          }
        }
        if (d < 99) {
          const dj = d + (s1 - 0.5) * 4;
          if (dj < 1.6) {
            out[o] = FOAM;
            continue;
          }
          if (dj < 3.4 && (X + Y) % 3 !== 0) v = 4.2;
          else if (dj < 7) v += 1.5;
          else if (dj < 11) v += 0.7;
        }
        color = pick(RAMPS[t === T.DEEP ? 0 : 1], Math.round(v));
      } else if (t === T.GRASS) {
        if (s2 > 0.66) v -= 1.1;
        if (s1 > 0.78) v += 0.5;
        color = pick(RAMPS[3], Math.round(v));
        if (r < 0.004) color = FLOWERS[hash2(X >> 1, Y >> 1) & 3];
      } else if (t === T.FOREST) {
        if (s2 > 0.6) v -= 1;
        color = pick(RAMPS[4], Math.round(v));
      } else if (t === T.SAND) {
        if ((Y + Math.floor(s1 * 7)) % 6 === 0) v -= 0.8;
        color = pick(RAMPS[2], Math.round(v + 0.2));
      } else if (t === T.HILLS) {
        if (s2 > 0.62 && ((X + Y) & 3) < 2) v -= 0.9;
        color = pick(RAMPS[5], Math.round(v));
      } else if (t === T.MOUNTAIN) {
        if ((X * 2 + Y + Math.floor(s1 * 9)) % 11 === 0) v -= 1.2;
        color = pick(RAMPS[6], Math.round(v));
      } else if (t === T.SNOW) {
        if (s2 > 0.7) v -= 0.8;
        color = pick(RAMPS[7], Math.round(v + 0.5));
        if (r < 0.01) color = WHITE;
      } else if (t === T.SWAMP) {
        color = pick(RAMPS[8], Math.round(v));
        if (s2 > 0.7 && s1 > 0.45) color = mix(POOL, pick(RAMPS[8], 0), bayer(X, Y) * 0.5);
      } else {
        v = 2 + (s2 - 0.5) * 3 + (bayer(X, Y) - 0.5);
        color = pick(RAMPS[9], Math.round(v));
        if (s2 > 0.72) color = RAMPS[9][0];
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

export function terrainSwatch(type: number, size: number): Uint32Array {
  const out = new Uint32Array(size * size);
  const r = RAMPS[type];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[y * size + x] = pick(r, Math.round(2 + (bayer(x, y) - 0.5) * 1.6 + (hash01(x, y) - 0.5)));
  return out;
}

export function terrainBaseColor(type: number): number {
  return RAMPS[type][2];
}

export { rgba };
