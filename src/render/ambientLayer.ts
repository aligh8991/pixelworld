import { Container, Sprite, Texture } from 'pixi.js';
import type { TileArrays } from '../shared/protocol';
import { AK, collectAmbient, createAmbientBuf } from './ambient';
import type { AmbientBuf } from './ambient';

function makeTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

// draws the moving details worked out in ambient.ts with a pool of sprites that sits between the map and the people
export class AmbientLayer {
  private box: Container;
  private sprites: Sprite[] = [];
  private tex: Texture[] = [];
  private buf: AmbientBuf = createAmbientBuf();

  constructor(parent: Container) {
    this.box = new Container();
    parent.addChild(this.box);
    this.tex[AK.GLINT] = makeTexture(3, 1, (g) => {
      g.fillStyle = '#c8f4ff';
      g.fillRect(0, 0, 3, 1);
      g.fillStyle = '#ffffff';
      g.fillRect(1, 0, 1, 1);
    });
    this.tex[AK.WAVE_H] = makeTexture(14, 2, (g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 14, 1);
      g.fillStyle = '#d6f6ff';
      g.fillRect(2, 1, 10, 1);
    });
    this.tex[AK.WAVE_V] = makeTexture(2, 14, (g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 1, 14);
      g.fillStyle = '#d6f6ff';
      g.fillRect(1, 2, 1, 10);
    });
    this.tex[AK.LAVA_GLOW] = makeTexture(32, 32, (g) => {
      const grad = g.createRadialGradient(16, 16, 2, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255,170,60,0.9)');
      grad.addColorStop(1, 'rgba(255,120,20,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
    });
    this.tex[AK.EMBER] = makeTexture(2, 2, (g) => {
      g.fillStyle = '#ffd23a';
      g.fillRect(0, 0, 2, 2);
    });
    this.tex[AK.SMOKE] = makeTexture(6, 6, (g) => {
      g.fillStyle = '#cfcfd8';
      g.fillRect(1, 0, 4, 1);
      g.fillRect(0, 1, 6, 4);
      g.fillRect(1, 5, 4, 1);
    });
  }

  // vx0..vy1 is the visible part of the map in map pixels, zoomAlpha fades everything out when zoomed far away
  update(tiles: TileArrays, vx0: number, vy0: number, vx1: number, vy1: number, now: number, zoomAlpha: number, sparse: boolean): void {
    this.box.visible = zoomAlpha > 0;
    if (!this.box.visible) return;
    collectAmbient(tiles, vx0, vy0, vx1, vy1, now, sparse, this.buf);
    const b = this.buf;
    for (let i = 0; i < b.n; i++) {
      let s = this.sprites[i];
      if (!s) {
        s = new Sprite();
        this.box.addChild(s);
        this.sprites[i] = s;
      }
      const k = b.kind[i];
      const t = this.tex[k];
      if (s.texture !== t) s.texture = t;
      s.position.set(b.x[i], b.y[i]);
      s.alpha = b.alpha[i] * zoomAlpha;
      s.scale.set(b.scale[i]);
      s.blendMode = k === AK.LAVA_GLOW ? 'add' : 'normal';
      s.visible = true;
    }
    for (let i = b.n; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }

  hide(): void {
    this.box.visible = false;
  }
}
