import { Container, Sprite, Texture } from 'pixi.js';
import type { TileArrays } from '../shared/protocol';
import { emitFx, FX } from './fx';

type Paint = (ctx: CanvasRenderingContext2D) => void;

const GROUND_MAX = 900;
const SKY_MAX = 500;

function makeTexture(w: number, h: number, paint: Paint): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d') as CanvasRenderingContext2D);
  const t = Texture.from(canvas);
  t.source.scaleMode = 'nearest';
  return t;
}

function dots(ctx: CanvasRenderingContext2D, color: string, pts: number[][]): void {
  ctx.fillStyle = color;
  for (const p of pts) ctx.fillRect(p[0], p[1], 1, 1);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// Sprites that move over the baked map: sea sparkles, lava embers, leaves, butterflies, chimney smoke and birds.
export class LivingLayer {
  readonly ground = new Container();
  readonly sky = new Container();
  private tiles: TileArrays | null = null;
  private tex: Record<number, Texture[]> = {};
  private groundPool: Sprite[] = [];
  private skyPool: Sprite[] = [];
  private groundUsed = 0;
  private skyUsed = 0;
  private ready = false;

  init(): void {
    const sparkle: Texture[] = [];
    sparkle.push(makeTexture(5, 5, (c) => dots(c, 'rgba(255,255,255,0.7)', [[2, 2]])));
    sparkle.push(makeTexture(5, 5, (c) => dots(c, 'rgba(255,255,255,0.9)', [[2, 1], [1, 2], [2, 2], [3, 2], [2, 3]])));
    sparkle.push(makeTexture(5, 5, (c) => dots(c, 'rgba(255,255,255,1)', [[2, 0], [2, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [2, 3], [2, 4]])));
    sparkle.push(makeTexture(5, 5, (c) => dots(c, 'rgba(255,255,255,0.6)', [[2, 1], [1, 2], [3, 2], [2, 3]])));
    this.tex[FX.SPARKLE] = sparkle;

    this.tex[FX.GLOW] = [
      makeTexture(32, 32, (c) => {
        const g = c.createRadialGradient(16, 16, 1, 16, 16, 16);
        g.addColorStop(0, 'rgba(255,150,40,0.7)');
        g.addColorStop(1, 'rgba(255,120,20,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 32, 32);
      }),
    ];

    this.tex[FX.EMBER] = ['#ffcf3a', '#ff8a22', '#ffe98a'].map((col) => makeTexture(2, 2, (c) => {
      c.fillStyle = col;
      c.fillRect(0, 0, 2, 2);
    }));

    this.tex[FX.LEAF] = ['#6aab4f', '#d4c24a', '#c9742e'].map((col) => makeTexture(3, 2, (c) => dots(c, col, [[0, 0], [1, 0], [1, 1], [2, 1]])));

    const wings = ['#ffd23a', '#f7a6c6', '#ffffff'];
    const bfly: Texture[] = [];
    for (const col of wings) {
      bfly.push(makeTexture(5, 4, (c) => {
        dots(c, col, [[0, 0], [1, 1], [3, 1], [4, 0]]);
        dots(c, '#2a1f2d', [[2, 1], [2, 2]]);
      }));
      bfly.push(makeTexture(5, 4, (c) => {
        dots(c, col, [[0, 1], [1, 1], [3, 1], [4, 1], [1, 2], [3, 2]]);
        dots(c, '#2a1f2d', [[2, 1], [2, 2]]);
      }));
    }
    this.tex[FX.BUTTERFLY] = bfly;

    this.tex[FX.SMOKE] = [3, 4, 5, 6].map((s) => makeTexture(s, s, (c) => {
      c.fillStyle = 'rgba(232,232,238,0.7)';
      c.fillRect(1, 0, s - 2, s);
      c.fillRect(0, 1, s, s - 2);
    }));

    this.tex[FX.BIRD] = [
      makeTexture(7, 3, (c) => dots(c, '#2a1f2d', [[0, 1], [1, 0], [2, 1], [3, 2], [4, 1], [5, 0], [6, 1]])),
      makeTexture(7, 3, (c) => dots(c, '#2a1f2d', [[0, 2], [1, 1], [2, 1], [3, 2], [4, 1], [5, 1], [6, 2]])),
    ];
    this.ready = true;
  }

  setTiles(t: TileArrays): void {
    this.tiles = t;
  }

  private put = (kind: number, variant: number, x: number, y: number, alpha: number, scale: number): void => {
    const list = this.tex[kind];
    if (!list || !list[variant]) return;
    const sky = kind === FX.LEAF || kind === FX.SMOKE || kind === FX.BIRD;
    if (sky ? this.skyUsed >= SKY_MAX : this.groundUsed >= GROUND_MAX) return;
    const pool = sky ? this.skyPool : this.groundPool;
    const i = sky ? this.skyUsed++ : this.groundUsed++;
    let s = pool[i];
    if (!s) {
      s = new Sprite();
      s.anchor.set(0.5, 0.5);
      (sky ? this.sky : this.ground).addChild(s);
      pool[i] = s;
    }
    s.texture = list[variant];
    s.position.set(Math.round(x), Math.round(y));
    s.alpha = clamp01(alpha);
    s.scale.set(scale);
    s.visible = true;
  };

  // called every frame with the visible map rectangle in map pixels
  update(now: number, vx0: number, vy0: number, vx1: number, vy1: number, zoom: number): void {
    const fade = clamp01((zoom - 0.5) / 0.15);
    this.ground.visible = fade > 0;
    this.sky.visible = fade > 0;
    if (!this.ready || !this.tiles || fade <= 0) return;
    this.ground.alpha = fade;
    this.sky.alpha = fade;
    this.groundUsed = 0;
    this.skyUsed = 0;
    emitFx(this.tiles, now, vx0, vy0, vx1, vy1, zoom, this.put);
    for (let i = this.groundUsed; i < this.groundPool.length; i++) this.groundPool[i].visible = false;
    for (let i = this.skyUsed; i < this.skyPool.length; i++) this.skyPool[i].visible = false;
  }
}
