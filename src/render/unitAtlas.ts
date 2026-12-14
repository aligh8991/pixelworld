import { UNIT_CELL_W, UNIT_CELL_H, unitImage } from './art/units';
import type { UnitSpec } from './art/units';

export interface AtlasCell {
  x: number;
  y: number;
}

// Packs unit sprites into one canvas the first time each variant is seen.
export class UnitAtlas {
  canvas: HTMLCanvasElement;
  resets = 0;
  private ctx: CanvasRenderingContext2D;
  private cols: number;
  private cells: number;
  private next = 0;
  private map = new Map<number, AtlasCell>();
  added = false;

  constructor(size: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.cols = Math.floor(size / UNIT_CELL_W);
    this.cells = this.cols * Math.floor(size / UNIT_CELL_H);
  }

  get(key: number, spec: UnitSpec): AtlasCell {
    const hit = this.map.get(key);
    if (hit) return hit;
    if (this.next >= this.cells) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.map.clear();
      this.next = 0;
      this.resets++;
    }
    const x = (this.next % this.cols) * UNIT_CELL_W;
    const y = Math.floor(this.next / this.cols) * UNIT_CELL_H;
    this.next++;
    const img = unitImage(spec);
    const data = new ImageData(new Uint8ClampedArray(img.px.slice().buffer), img.w, img.h);
    this.ctx.putImageData(data, x, y);
    const cell = { x, y };
    this.map.set(key, cell);
    this.added = true;
    return cell;
  }
}
