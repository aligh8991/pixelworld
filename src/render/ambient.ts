import { T, B, TILE } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import { hash2 } from './art/color';

// Things that move on top of the painted map: sparkles and waves on the water, glow and embers on lava, smoke over houses.
// This file only works out where each one is and how bright it is; ambientLayer.ts draws them.
export const AK = { GLINT: 0, WAVE_H: 1, WAVE_V: 2, LAVA_GLOW: 3, EMBER: 4, SMOKE: 5 };
export const MAX_AMBIENT = 3200;

export interface AmbientBuf {
  n: number;
  kind: Uint8Array;
  x: Float32Array;
  y: Float32Array;
  alpha: Float32Array;
  scale: Float32Array;
}

export function createAmbientBuf(): AmbientBuf {
  return {
    n: 0,
    kind: new Uint8Array(MAX_AMBIENT),
    x: new Float32Array(MAX_AMBIENT),
    y: new Float32Array(MAX_AMBIENT),
    alpha: new Float32Array(MAX_AMBIENT),
    scale: new Float32Array(MAX_AMBIENT),
  };
}

function add(buf: AmbientBuf, kind: number, x: number, y: number, alpha: number, scale: number): void {
  if (buf.n >= MAX_AMBIENT || alpha < 0.04) return;
  const i = buf.n++;
  buf.kind[i] = kind;
  buf.x[i] = x;
  buf.y[i] = y;
  buf.alpha[i] = alpha > 1 ? 1 : alpha;
  buf.scale[i] = scale;
}

// vx0..vy1 is the visible part of the map in map pixels, now is in milliseconds, sparse thins out the sparkles when zoomed out
export function collectAmbient(tiles: TileArrays, vx0: number, vy0: number, vx1: number, vy1: number, now: number, sparse: boolean, buf: AmbientBuf): void {
  buf.n = 0;
  const n = tiles.size;
  const { type, bld, bvar } = tiles;
  const x0 = Math.max(0, Math.floor(vx0 / TILE) - 1);
  const x1 = Math.min(n - 1, Math.floor(vx1 / TILE) + 1);
  const y0 = Math.max(0, Math.floor(vy0 / TILE) - 1);
  const y1 = Math.min(n - 1, Math.floor(vy1 / TILE) + 2);
  const glintMask = sparse ? 7 : 3;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const idx = ty * n + tx;
      const tp = type[idx];
      const h = hash2(tx, ty);
      const ph = ((h >>> 8) & 1023) / 1023;
      const px = tx * TILE;
      const py = ty * TILE;
      if (tp <= T.OCEAN) {
        if ((h & glintMask) === 0) {
          const k = (now / 900 + ph) % 1;
          const a = (k < 0.5 ? k * 2 : (1 - k) * 2) * 0.85;
          add(buf, AK.GLINT, px + 2 + ((h >>> 4) % 11), py + 2 + ((h >>> 12) % 12), a, 1);
        }
        // a wave rolls in toward the shore wherever land is next to this water tile
        let dir = -1;
        if (ty > 0 && type[idx - n] > T.OCEAN) dir = 0;
        else if (ty < n - 1 && type[idx + n] > T.OCEAN) dir = 1;
        else if (tx > 0 && type[idx - 1] > T.OCEAN) dir = 2;
        else if (tx < n - 1 && type[idx + 1] > T.OCEAN) dir = 3;
        if (dir >= 0) {
          const prog = (now / 2600 + ph) % 1;
          const a = Math.sin(prog * Math.PI) * 0.7;
          const off = 12 - prog * 8;
          if (dir === 0) add(buf, AK.WAVE_H, px + 1, py + off, a, 1);
          else if (dir === 1) add(buf, AK.WAVE_H, px + 1, py + 16 - off - 2, a, 1);
          else if (dir === 2) add(buf, AK.WAVE_V, px + off, py + 1, a, 1);
          else add(buf, AK.WAVE_V, px + 16 - off - 2, py + 1, a, 1);
        }
      } else if (tp === T.LAVA) {
        add(buf, AK.LAVA_GLOW, px - 8, py - 8, 0.22 + 0.12 * Math.sin(now / 500 + ph * 6.28), 1);
        if ((h & 1) === 0) {
          const prog = (now / 1400 + ph) % 1;
          add(buf, AK.EMBER, px + 3 + ((h >>> 5) % 10) + Math.sin(prog * 6 + ph * 6) * 2, py + 12 - prog * 14, (1 - prog) * 0.9, 1);
        }
      }
      // chimney smoke over houses with a roof: once per 2x2 house, from its bottom-right tile
      if (bld[idx] === B.HOUSE && (bvar[idx] & 3) === 3 && bvar[idx] >> 2 >= 1 && (h & 1) === 0) {
        for (let i = 0; i < 3; i++) {
          const prog = (now / 3200 + ph + i / 3) % 1;
          add(buf, AK.SMOKE, (tx - 1) * TILE + 20 + Math.sin(prog * 5 + ph * 6) * 2 + prog * 4, (ty - 1) * TILE + 2 - prog * 18, (1 - prog) * 0.5, 0.6 + prog * 0.9);
        }
      }
    }
  }
}
