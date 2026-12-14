import { createRng } from '../sim/rng';

export class PixelGrid {
  w: number;
  h: number;
  px: (string | null)[];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }

  set(x: number, y: number, c: string | null): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }

  get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }

  rect(x: number, y: number, w: number, h: number, c: string | null): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  rows(rows: string[], pal: Record<string, string>, ox: number, oy: number): void {
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const c = pal[rows[y][x]];
        if (c) this.set(ox + x, oy + y, c);
      }
    }
  }

  innerOutline(color: string, edgeOpaque: boolean): void {
    const out: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!this.get(x, y)) continue;
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const d of nb) {
          const nx = x + d[0];
          const ny = y + d[1];
          const inside = nx >= 0 && ny >= 0 && nx < this.w && ny < this.h;
          if (inside ? !this.get(nx, ny) : !edgeOpaque) {
            out.push(y * this.w + x);
            break;
          }
        }
      }
    }
    for (const i of out) this.px[i] = color;
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const col = this.px[y * this.w + x];
        if (col) {
          ctx.fillStyle = col;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    return c;
  }
}

export function seeded(seed: number): () => number {
  return createRng(seed).next;
}

export function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
