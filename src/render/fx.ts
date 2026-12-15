import { T, R, B, TILE } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import { hash2 } from './art/color';

// Little lives on the map: sparkles on the sea, embers over lava, falling leaves, butterflies, chimney smoke and birds.
// This file only decides what is where; living.ts turns it into sprites.
export const FX = { SPARKLE: 0, GLOW: 1, EMBER: 2, LEAF: 3, BUTTERFLY: 4, SMOKE: 5, BIRD: 6 };

// kind, variant, x and y in map pixels, alpha 0-1, scale
export type Put = (kind: number, variant: number, x: number, y: number, alpha: number, scale: number) => void;

const BIRDS = 10;

function isWater(type: Uint8Array, n: number, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= n || y >= n) return true;
  return type[y * n + x] <= T.OCEAN;
}

// a water tile with open sea all around it, so sparkles never land on a beach
function openSea(type: Uint8Array, n: number, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!isWater(type, n, x + dx, y + dy)) return false;
  return isWater(type, n, x + 2, y) && isWater(type, n, x - 2, y) && isWater(type, n, x, y + 2) && isWater(type, n, x, y - 2);
}

function wholeHouse(bld: Uint8Array, bvar: Uint8Array, n: number, x: number, y: number): boolean {
  const i = y * n + x;
  return x > 0 && y > 0 && (bvar[i] & 3) === 3 && bld[i] === B.HOUSE && bld[i - 1] === B.HOUSE && bld[i - n] === B.HOUSE && bld[i - n - 1] === B.HOUSE;
}

export function emitFx(tiles: TileArrays, now: number, vx0: number, vy0: number, vx1: number, vy1: number, zoom: number, put: Put): void {
  const n = tiles.size;
  const { type, res, bld, bvar } = tiles;
  const tx0 = Math.max(2, Math.floor(vx0 / TILE) - 2);
  const ty0 = Math.max(2, Math.floor(vy0 / TILE) - 2);
  const tx1 = Math.min(n - 3, Math.ceil(vx1 / TILE) + 2);
  const ty1 = Math.min(n - 3, Math.ceil(vy1 / TILE) + 2);
  const near = zoom >= 0.8;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const idx = ty * n + tx;
      const t = type[idx];
      const h = hash2(tx * 7 + 13, ty * 13 + 5);
      if (t <= T.OCEAN) {
        if ((h & 7) === 0 && openSea(type, n, tx, ty)) {
          const p = (now + ((h >>> 3) % 2000)) % 2000;
          if (p < 480) put(FX.SPARKLE, Math.floor(p / 120), tx * TILE + 3 + ((h >>> 8) % 10), ty * TILE + 3 + ((h >>> 12) % 10), 1, 1);
        }
      } else if (t === T.LAVA) {
        put(FX.GLOW, 0, tx * TILE + 8, ty * TILE + 8, 0.28 + 0.14 * Math.sin(now / 520 + (h & 255) / 40), 1);
        if ((h & 1) === 0) {
          for (let k = 0; k < 2; k++) {
            const u = (now / 2200 + ((h >>> (2 + k * 5)) & 255) / 256) % 1;
            put(FX.EMBER, ((h >>> k) % 3), tx * TILE + 4 + ((h >>> (3 + k * 3)) % 8) + Math.sin(u * 9 + k) * 2.5, ty * TILE + 8 - u * 26, (1 - u) * 0.95, 1);
          }
        }
      } else if (near && bld[idx] === B.NONE) {
        if (t === T.FOREST && h % 36 === 0) {
          const u = (now / 7000 + ((h >>> 6) % 100) / 100) % 1;
          put(FX.LEAF, h % 3, tx * TILE + 8 + u * 46 + Math.sin(u * 14 + h) * 4, ty * TILE - 4 + u * 34, Math.sin(u * Math.PI), 1);
        } else if (t === T.GRASS && h % 53 === 0 && res[idx] !== R.TREE) {
          const a = now / (800 + (h & 255)) + (h & 1023);
          const frame = Math.floor(now / 160 + h) & 1;
          put(FX.BUTTERFLY, ((h >>> 5) % 3) * 2 + frame, tx * TILE + 8 + Math.sin(a * 1.3) * 9, ty * TILE + 8 + Math.cos(a) * 5 - 6, 1, 1);
        }
      }
      if (near && bld[idx] === B.HOUSE && ((h >>> 4) & 3) === 0 && wholeHouse(bld, bvar, n, tx, ty)) {
        const ox = (tx - 1) * TILE + 22;
        const oy = (ty - 1) * TILE + 3;
        for (let k = 0; k < 3; k++) {
          const u = (now / 3000 + k / 3 + (h & 255) / 256) % 1;
          put(FX.SMOKE, Math.min(3, Math.floor(u * 4)), ox + u * 8 + Math.sin(u * 7) * 1.5, oy - u * 22, 0.55 * (1 - u), 0.7 + u * 0.9);
        }
      }
    }
  }
  if (zoom >= 0.5) {
    const span = n * TILE;
    for (let i = 0; i < BIRDS; i++) {
      const speed = 9 + (i % 4) * 2;
      const x = ((now / 1000) * speed + i * 3777) % (span + 400) - 200;
      const y = ((i * 977) % span) + Math.sin(now / 1500 + i) * 12;
      if (x < vx0 - 20 || x > vx1 + 20 || y < vy0 - 20 || y > vy1 + 20) continue;
      put(FX.BIRD, (Math.floor(now / 220) + i) & 1, x, y, 0.9, 1);
    }
  }
}
