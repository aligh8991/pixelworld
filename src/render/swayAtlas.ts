import type { Img } from './art/img';

// One shared texture that holds every sway frame of every tree and plant, so thousands of them draw in a single batch.
export class SwayAtlas {
  canvas: HTMLCanvasElement;
  added = false;
  private ctx: CanvasRenderingContext2D;
  private size: number;
  private x = 1;
  private y = 1;
  private rowH = 0;

  constructor(size: number) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
  }

  // draws the image into the next free spot and returns where it went, or null when the atlas is full
  add(img: Img): { x: number; y: number } | null {
    if (this.x + img.w + 1 > this.size) {
      this.x = 1;
      this.y += this.rowH + 1;
      this.rowH = 0;
    }
    if (this.y + img.h + 1 > this.size) return null;
    const data = new ImageData(new Uint8ClampedArray(img.px.buffer, img.px.byteOffset, img.px.byteLength), img.w, img.h);
    this.ctx.putImageData(data, this.x, this.y);
    const at = { x: this.x, y: this.y };
    this.x += img.w + 1;
    this.rowH = Math.max(this.rowH, img.h);
    this.added = true;
    return at;
  }
}
