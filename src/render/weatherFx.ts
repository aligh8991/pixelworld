import { Container, Sprite, Texture } from 'pixi.js';
import { TILE } from '../shared/constants';
import { hash2 } from './art/color';

// five numbers per cloud, see FromWorker in shared/protocol.ts
const STRIDE = 5;
// how high a cloud floats over the ground, and how far a raindrop falls, in map pixels
const CLOUD_HEIGHT = 26;
const FALL = 24;

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

// Rain clouds made of soft round puffs, a shadow on the ground under each one, and raindrops falling inside it.
export class WeatherFx {
  private puffTex: Texture;
  private shadowTex: Texture;
  private dropTex: Texture;
  private shadowLayer = new Container();
  private dropLayer = new Container();
  private cloudLayer = new Container();
  private shadows: Sprite[] = [];
  private puffs: Sprite[] = [];
  private drops: Sprite[] = [];

  constructor(layer: Container) {
    this.puffTex = canvasTexture(30, 18, (ctx) => {
      ctx.fillStyle = '#aab3c8';
      ctx.beginPath();
      ctx.ellipse(15, 11, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e9edf7';
      ctx.beginPath();
      ctx.ellipse(15, 8, 13, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    this.shadowTex = canvasTexture(32, 16, (ctx) => {
      ctx.fillStyle = '#141c32';
      ctx.beginPath();
      ctx.ellipse(16, 8, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    this.dropTex = canvasTexture(1, 6, (ctx) => {
      ctx.fillStyle = '#a9cbff';
      ctx.fillRect(0, 0, 1, 6);
    });
    layer.addChild(this.shadowLayer);
    layer.addChild(this.dropLayer);
    layer.addChild(this.cloudLayer);
  }

  private take(pool: Sprite[], layer: Container, tex: Texture, i: number): Sprite {
    let s = pool[i];
    if (!s) {
      s = new Sprite(tex);
      s.anchor.set(0.5);
      layer.addChild(s);
      pool[i] = s;
    }
    s.visible = true;
    return s;
  }

  update(c: Float32Array, now: number, maxDrops: number): void {
    const n = Math.floor(c.length / STRIDE);
    const perCloud = n > 0 ? Math.floor(maxDrops / n) : 0;
    let ps = 0;
    let ss = 0;
    let ds = 0;
    for (let k = 0; k < n; k++) {
      const cx = c[k * STRIDE] * TILE;
      const cy = c[k * STRIDE + 1] * TILE;
      const r = c[k * STRIDE + 2] * TILE;
      const thick = c[k * STRIDE + 3];
      const id = Math.floor(c[k * STRIDE + 4]);
      if (thick <= 0) continue;

      const shadow = this.take(this.shadows, this.shadowLayer, this.shadowTex, ss++);
      shadow.position.set(cx, cy + 4);
      shadow.scale.set((r * 1.9) / 32, (r * 1.3) / 16);
      shadow.alpha = 0.24 * thick;

      const count = Math.min(14, 4 + Math.round((r / TILE) * 1.2));
      for (let j = 0; j < count; j++) {
        const h = hash2(id * 13 + j * 7, j * 3 + id) >>> 0;
        const ox = ((h & 255) / 255 - 0.5) * 2 * r * 0.75;
        const oy = (((h >>> 8) & 255) / 255 - 0.5) * 2 * r * 0.28;
        const sz = 1.3 + (((h >>> 16) & 7) / 8) * 1.4;
        const p = this.take(this.puffs, this.cloudLayer, this.puffTex, ps++);
        p.position.set(cx + ox, cy - CLOUD_HEIGHT + oy);
        p.scale.set(sz);
        p.alpha = 0.5 + 0.45 * thick;
      }

      const want = Math.floor((r / TILE) * (r / TILE) * 1.6 * thick);
      const dc = Math.min(perCloud, want);
      for (let j = 0; j < dc; j++) {
        const h = hash2(id * 29 + j, j * 5 + 11) >>> 0;
        const ox = ((h & 255) / 255 - 0.5) * 2 * r * 0.8;
        const oy = (((h >>> 8) & 255) / 255 - 0.5) * 2 * r * 0.5;
        const phase = (now / 520 + ((h >>> 16) & 255) / 255) % 1;
        const d = this.take(this.drops, this.dropLayer, this.dropTex, ds++);
        d.position.set(cx + ox, cy + oy - FALL * (1 - phase));
        d.alpha = 0.35 + 0.4 * thick;
      }
    }
    for (let i = ps; i < this.puffs.length; i++) this.puffs[i].visible = false;
    for (let i = ss; i < this.shadows.length; i++) this.shadows[i].visible = false;
    for (let i = ds; i < this.drops.length; i++) this.drops[i].visible = false;
  }
}
