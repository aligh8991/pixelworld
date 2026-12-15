import { Sprite, Texture } from 'pixi.js';
import type { Container } from 'pixi.js';
import { snowAt, leavesAt, petalsAt } from '../shared/calendar';

// Snowflakes in winter, falling leaves in autumn and blossom petals in spring. They are drawn over the whole screen (not on the map),
// so they look the same at every zoom, and they drift sideways with the wind.
const LEAF_COLORS = ['#e8872f', '#c4552b', '#d8b03a'];
const PETAL_COLORS = ['#f6c6dc', '#ffffff'];

function solid(color: string, w: number, h: number): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

export class SeasonFx {
  private layer: Container;
  // textures for [flakes, leaves, petals]
  private tex: Texture[][];
  private sprites: Sprite[] = [];
  private x: number[] = [];
  private y: number[] = [];
  private vx: number[] = [];
  private vy: number[] = [];
  private ph: number[] = [];
  private sway: number[] = [];
  private placed: boolean[] = [];

  constructor(layer: Container) {
    this.layer = layer;
    this.tex = [[solid('#ffffff', 2, 2)], LEAF_COLORS.map((c) => solid(c, 3, 2)), PETAL_COLORS.map((c) => solid(c, 2, 2))];
  }

  // puts particle i at the top of the screen, or anywhere on it when the season has just filled the air
  private place(i: number, w: number, h: number, anywhere: boolean, weights: number[]): void {
    const sum = weights[0] + weights[1] + weights[2];
    let r = Math.random() * (sum > 0 ? sum : 1);
    let kind = 0;
    if (r >= weights[0]) {
      r -= weights[0];
      kind = r < weights[1] ? 1 : 2;
    }
    const set = this.tex[kind];
    const s = this.sprites[i];
    s.texture = set[Math.floor(Math.random() * set.length)];
    s.scale.set(2);
    s.alpha = kind === 0 ? 0.9 : 0.95;
    this.x[i] = Math.random() * (w + 40) - 20;
    this.y[i] = anywhere ? Math.random() * h : -6;
    this.vy[i] = kind === 0 ? 24 + Math.random() * 30 : kind === 1 ? 22 + Math.random() * 22 : 14 + Math.random() * 14;
    this.vx[i] = kind === 1 ? 10 + Math.random() * 14 : 0;
    this.sway[i] = kind === 0 ? 10 : kind === 1 ? 26 : 16;
    this.ph[i] = Math.random() * 6.28;
    this.placed[i] = true;
  }

  // w and h are the screen size, ms the time since the last frame, tick the simulation clock, max the most particles quality allows,
  // and wind the sideways push (about -1 to 1)
  update(w: number, h: number, ms: number, tick: number, max: number, wind: number): void {
    const snow = snowAt(tick);
    const leaves = leavesAt(tick) * 0.6;
    const petals = petalsAt(tick) * 0.35;
    const weights = [snow, leaves, petals];
    const want = max <= 0 ? 0 : Math.round(max * Math.max(snow, leaves, petals));
    const dt = Math.min(0.05, ms / 1000);
    for (let i = 0; i < want; i++) {
      let s = this.sprites[i];
      if (!s) {
        s = new Sprite();
        this.layer.addChild(s);
        this.sprites[i] = s;
        this.placed[i] = false;
      }
      if (!this.placed[i]) this.place(i, w, h, true, weights);
      this.ph[i] += dt * 2.2;
      this.y[i] += this.vy[i] * dt;
      this.x[i] += (this.vx[i] + wind * 22 + Math.sin(this.ph[i]) * this.sway[i]) * dt;
      if (this.y[i] > h + 6 || this.x[i] > w + 30 || this.x[i] < -30) this.place(i, w, h, false, weights);
      s.position.set(this.x[i], this.y[i]);
      s.visible = true;
    }
    for (let i = want; i < this.sprites.length; i++) {
      this.sprites[i].visible = false;
      this.placed[i] = false;
    }
  }
}
