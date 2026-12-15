import { Sprite } from 'pixi.js';
import type { Container, Texture } from 'pixi.js';
import { TILE, R, B, T } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import { hash2 } from './art/color';
import { treeSpriteFor } from './art/chunk';
import { reflectionImg, REFLECT_PAD, REFLECT_PHASES, glintImg, GLINT_FRAMES, ringImg, RING_FRAMES, wakeImg, WAKE_PHASES, WAKE_W, WAKE_H, WAKE_AX, WAKE_AY } from './art/water';
import type { Img, Sprite as ArtSprite } from './art/img';

const MAX_REFLECTIONS = 600;
const MAX_GLINTS = 500;
const MAX_SHIP_FX = 240;
// how long each glint stays: a few steps of the glint pictures, then a pause
const GLINT_STEPS = [0, 1, 2, 1, -1, -1, -1, -1];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// Reflections of shore trees, glints on the water, and rings and wakes around ships, all as sprites in one layer.
export class WaterFx {
  private layer: Container;
  private makeTex: (img: Img) => Texture;
  private reflect = new Map<ArtSprite, Texture[]>();
  private glintTex: Texture[] = [];
  private ringTex: Texture[] = [];
  private wakeTex: Texture[][] = [[], []];
  private reflSprites: Sprite[] = [];
  private glintSprites: Sprite[] = [];
  private shipSprites: Sprite[] = [];

  constructor(layer: Container, makeTex: (img: Img) => Texture) {
    this.layer = layer;
    this.makeTex = makeTex;
  }

  private ensureTextures(): void {
    if (this.glintTex.length > 0) return;
    for (let f = 0; f < GLINT_FRAMES; f++) this.glintTex.push(this.makeTex(glintImg(f)));
    for (let i = 0; i < RING_FRAMES; i++) this.ringTex.push(this.makeTex(ringImg(i)));
    for (let v = 0; v < 2; v++) for (let p = 0; p < WAKE_PHASES; p++) this.wakeTex[v].push(this.makeTex(wakeImg(v === 1, p)));
  }

  private reflectFrames(art: ArtSprite): Texture[] {
    let frames = this.reflect.get(art);
    if (!frames) {
      frames = [];
      for (let p = 0; p < REFLECT_PHASES; p++) frames.push(this.makeTex(reflectionImg(art, p)));
      this.reflect.set(art, frames);
    }
    return frames;
  }

  private pooled(list: Sprite[], i: number): Sprite {
    let s = list[i];
    if (!s) {
      s = new Sprite();
      this.layer.addChild(s);
      list[i] = s;
    }
    return s;
  }

  // clock is the wind clock in ms; detail (0-1) fades reflections and glints in when zoomed in;
  // ships holds x, y, dx, dy for each ship (world pixels, and tiles moved since the last frame)
  update(tiles: TileArrays, vx0: number, vy0: number, vx1: number, vy1: number, clock: number, detail: number, ships: number[], shipN: number): void {
    this.ensureTextures();
    const n = tiles.size;
    let rs = 0;
    let gs = 0;
    if (detail > 0) {
      const x0 = Math.max(0, Math.floor(vx0 / TILE) - 1);
      const x1 = Math.min(n - 1, Math.floor(vx1 / TILE) + 1);
      const y0 = Math.max(0, Math.floor(vy0 / TILE) - 2);
      const y1 = Math.min(n - 1, Math.floor(vy1 / TILE) + 1);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * n + x;
          const t = tiles.type[idx];
          if (t <= T.OCEAN) {
            if (gs >= MAX_GLINTS) continue;
            const h = hash2(x * 13 + 5, y * 29 + 11);
            if (h % 1000 >= 45) continue;
            const step = GLINT_STEPS[(Math.floor(clock / 210) + (h >>> 12)) % GLINT_STEPS.length];
            if (step < 0) continue;
            const s = this.pooled(this.glintSprites, gs);
            s.texture = this.glintTex[step];
            s.anchor.set(0.5);
            s.position.set(x * TILE + 1 + ((h >>> 8) % 14), y * TILE + 1 + ((h >>> 16) % 14));
            s.alpha = 0.9 * detail;
            s.visible = true;
            gs++;
          } else if (tiles.res[idx] === R.TREE && tiles.bld[idx] === B.NONE && y + 1 < n && tiles.type[idx + n] <= T.OCEAN) {
            if (rs >= MAX_REFLECTIONS) continue;
            // the same tree and place as the tree sprite itself (see GameRenderer.updateTrees)
            const h = hash2(x, y);
            const art = treeSpriteFor(t, h);
            const frames = this.reflectFrames(art);
            const s = this.pooled(this.reflSprites, rs);
            s.texture = frames[(Math.floor(clock / 420) + (h & 3)) % REFLECT_PHASES];
            s.anchor.set((art.ax + REFLECT_PAD) / (art.img.w + REFLECT_PAD * 2), 0);
            s.position.set(x * TILE + 8 + ((h % 9) - 4), y * TILE + 14 + (((h >> 4) % 7) - 3) + 1);
            s.alpha = detail;
            s.visible = true;
            rs++;
          }
        }
      }
    }
    for (let i = rs; i < this.reflSprites.length; i++) this.reflSprites[i].visible = false;
    for (let i = gs; i < this.glintSprites.length; i++) this.glintSprites[i].visible = false;

    let fx = 0;
    for (let i = 0; i < shipN && fx < MAX_SHIP_FX - 3; i++) {
      const x = ships[i * 4];
      const y = ships[i * 4 + 1] + 1;
      const dx = ships[i * 4 + 2];
      const dy = ships[i * 4 + 3];
      const moving = Math.hypot(dx, dy) > 0.004;
      if (moving) {
        const vertical = Math.abs(dy) > Math.abs(dx) * 1.4;
        const w = this.pooled(this.shipSprites, fx++);
        w.texture = this.wakeTex[vertical ? 1 : 0][Math.floor(clock / 260) % WAKE_PHASES];
        if (vertical) {
          w.anchor.set(WAKE_AY / WAKE_W, WAKE_AX / WAKE_H);
          w.scale.set(1, dy > 0 ? 1 : -1);
        } else {
          w.anchor.set(WAKE_AX / WAKE_W, WAKE_AY / WAKE_H);
          w.scale.set(dx > 0 ? 1 : -1, 1);
        }
        w.position.set(x, y);
        w.alpha = 1;
        w.visible = true;
      }
      // rings spread around every ship: slowly when it lies still, as a small bow wave when it sails
      const rings = moving ? 1 : 2;
      for (let k = 0; k < rings; k++) {
        const p = (clock / (moving ? 900 : 2200) + i * 0.37 + k * 0.5) % 1;
        const r = this.pooled(this.shipSprites, fx++);
        r.texture = this.ringTex[Math.min(RING_FRAMES - 1, Math.floor(p * RING_FRAMES))];
        r.anchor.set(0.5);
        r.scale.set(moving ? 0.7 : 1);
        r.position.set(x, y);
        r.alpha = 1;
        r.visible = true;
      }
    }
    for (let i = fx; i < this.shipSprites.length; i++) this.shipSprites[i].visible = false;
  }
}

export { clamp01 };
