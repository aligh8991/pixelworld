import type { Img } from './art/img';

export interface AtlasCell {
  x: number;
  y: number;
}

// Packs sprites into one canvas the first time each variant is seen.
export class UnitAtlas {
  canvas: HTMLCanvasElement;
  resets = 0;
  private ctx: CanvasRenderingContext2D;
  private cols: number;
  private cells: number;
  private cellW: number;
  private cellH: number;
  private next = 0;
  private map = new Map<number, AtlasCell>();
  added = false;

  constructor(size: number, cellW: number, cellH: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.cellW = cellW;
    this.cellH = cellH;
    this.cols = Math.floor(size / cellW);
    this.cells = this.cols * Math.floor(size / cellH);
  }

  get(key: number, make: () => Img): AtlasCell {
    const hit = this.map.get(key);
    if (hit) return hit;
    if (this.next >= this.cells) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.map.clear();
      this.next = 0;
      this.resets++;
    }
    const x = (this.next % this.cols) * this.cellW;
    const y = Math.floor(this.next / this.cols) * this.cellH;
    this.next++;
    const img = make();
    const data = new ImageData(new Uint8ClampedArray(img.px.slice().buffer), img.w, img.h);
    this.ctx.putImageData(data, x, y);
    const cell = { x, y };
    this.map.set(key, cell);
    this.added = true;
    return cell;
  }
}
