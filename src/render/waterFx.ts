import { Sprite } from 'pixi.js';
import type { Container, Texture } from 'pixi.js';
import { TILE, R, B, T } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import { hash2 } from './art/color';
import { treeSpriteFor, dockSpotAt, DOCK_SPOT } from './art/chunk';
import { shipImg, kingdomHex, SHIP_AX, SHIP_AY } from './art/ships';
import { reflectionImg, REFLECT_PAD, REFLECT_PHASES, glintImg, GLINT_FRAMES, ringImg, RING_FRAMES, wakeImg, WAKE_PHASES, WAKE_W, WAKE_H, WAKE_AX, WAKE_AY } from './art/water';
import { glitterWeight, sunStripe, GLITTER_PERIOD } from './sky';
import type { Sky } from './sky';
import { windTuning } from './windTuning';
import { qualityOf } from './quality';
import type { Img, Sprite as ArtSprite } from './art/img';

const MAX_SHIP_FX = 240;
// how long each glint stays: a few steps of the glint pictures, then a pause
const GLINT_STEPS = [0, 1, 2, 1, -1, -1, -1, -1];
// numbers stored for each ship: x, y, dx, dy, flipped, kind, race, color, heading, frame
export const SHIP_FX_STRIDE = 10;
// The sea is calm: only a few glints in the open water (this many in a thousand tiles) and, where the sun or the moon shines, a lighter stripe of them (at most this many in a thousand).
const CALM_GLINTS = 10;
const GLITTER_SHARE = 200;

// Reflections of shore trees, docks and ships, sun and moon glitter, glints on the water, and rings and wakes around ships,
// all as sprites in one layer. How many of each is drawn depends on the quality preset.
export class WaterFx {
  private layer: Container;
  private makeTex: (img: Img) => Texture;
  private reflect = new Map<ArtSprite, Texture[]>();
  private shipArts = new Map<number, ArtSprite>();
  private glintTex: Texture[] = [];
  private ringTex: Texture[] = [];
  private wakeTex: Texture[][] = [[], []];
  private reflSprites: Sprite[] = [];
  private glintSprites: Sprite[] = [];
  private shipSprites: Sprite[] = [];
  private shipReflSprites: Sprite[] = [];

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

  // the picture of a ship, the same one the ship sprite shows, so its reflection matches it
  private shipArt(kind: number, race: number, color: number, heading: number, frame: number): ArtSprite {
    const key = ((((kind * 4 + race) * 9 + color) * 3 + heading) * 2 + frame) >>> 0;
    let art = this.shipArts.get(key);
    if (!art) {
      art = { img: shipImg(kind, race, heading, frame, kingdomHex(color)), ax: SHIP_AX, ay: SHIP_AY };
      this.shipArts.set(key, art);
    }
    return art;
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

  private placeReflection(list: Sprite[], i: number, art: ArtSprite, phase: number, x: number, y: number, flip: boolean, alpha: number): void {
    const frames = this.reflectFrames(art);
    const s = this.pooled(list, i);
    s.texture = frames[phase % REFLECT_PHASES];
    s.anchor.set((art.ax + REFLECT_PAD) / (art.img.w + REFLECT_PAD * 2), 0);
    s.scale.set(flip ? -1 : 1, 1);
    s.position.set(x, y);
    s.alpha = alpha;
    s.visible = true;
  }

  // clock is the wind clock in ms and sky the current sun and moon; detail (0-1) fades reflections and glints in when zoomed in;
  // ships holds SHIP_FX_STRIDE numbers for each ship (see above; x and y in world pixels, dx and dy in tiles per frame)
  update(tiles: TileArrays, kmeta: Int8Array, vx0: number, vy0: number, vx1: number, vy1: number, clock: number, sky: Sky, detail: number, ships: number[], shipN: number): void {
    this.ensureTextures();
    const n = tiles.size;
    const q = qualityOf(windTuning.quality);
    const maxRefl = q.reflections;
    const maxGlints = q.glints;
    const maxShipRefl = q.shipReflections;
    // the share of glints that is drawn, in thousandths
    const gd = q.glintDensity;
    const reflect = windTuning.reflect;
    const reflAlpha = Math.min(1, 0.9 * reflect);
    const sunK = Math.min(1.5, sky.sun * reflect);
    const moonK = Math.min(1.5, sky.moon * reflect);
    const sunOn = sunK > 0.03;
    const moonOn = moonK > 0.03;
    const sunC = sunStripe(sky.day);
    const moonC = sunC + GLITTER_PERIOD / 2;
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
          const bd = tiles.bld[idx];
          if (bd === B.FISHDOCK || bd === B.HARBOR) {
            if (rs < maxRefl && dockSpotAt(tiles, x, y, kmeta) && DOCK_SPOT.art) {
              this.placeReflection(this.reflSprites, rs, DOCK_SPOT.art, Math.floor(clock / 420) + (x & 3), DOCK_SPOT.x, DOCK_SPOT.y + 1, false, detail * reflAlpha);
              rs++;
            }
            continue;
          }
          if (t <= T.OCEAN) {
            if (gs >= maxGlints) continue;
            if (sunOn || moonOn) {
              // sun and moon glitter: stripes of denser, tinted sparkles that drift across the water
              const u = x * 0.8 + y * 0.6;
              const ws = sunOn ? glitterWeight(u, sunC) * sunK : 0;
              const wm = moonOn ? glitterWeight(u, moonC) * moonK : 0;
              const wgt = ws >= wm ? ws : wm;
              if (wgt > 0.08) {
                const g = hash2(x * 7 + 1, y * 5 + 9);
                if (g % 1000 < GLITTER_SHARE * wgt * gd) {
                  const step = GLINT_STEPS[(Math.floor(clock / 170) + (g >>> 12)) % GLINT_STEPS.length];
                  if (step >= 0) {
                    const s = this.pooled(this.glintSprites, gs);
                    s.texture = this.glintTex[step];
                    s.anchor.set(0.5);
                    s.tint = ws >= wm ? sky.sunTint : sky.moonTint;
                    s.scale.set(step === 1 && wgt > 0.5 ? 2 : 1);
                    s.position.set(x * TILE + 1 + ((g >>> 8) % 14), y * TILE + 1 + ((g >>> 16) % 14));
                    s.alpha = Math.min(1, detail * Math.min(1, wgt + 0.35));
                    s.visible = true;
                    gs++;
                    continue;
                  }
                }
              }
            }
            const h = hash2(x * 13 + 5, y * 29 + 11);
            if (h % 1000 >= CALM_GLINTS * gd) continue;
            const step = GLINT_STEPS[(Math.floor(clock / 210) + (h >>> 12)) % GLINT_STEPS.length];
            if (step < 0) continue;
            const s = this.pooled(this.glintSprites, gs);
            s.texture = this.glintTex[step];
            s.anchor.set(0.5);
            s.tint = 0xffffff;
            s.scale.set(1);
            s.position.set(x * TILE + 1 + ((h >>> 8) % 14), y * TILE + 1 + ((h >>> 16) % 14));
            s.alpha = 0.9 * detail;
            s.visible = true;
            gs++;
          } else if (tiles.res[idx] === R.TREE && bd === B.NONE && y + 1 < n && (tiles.type[idx + n] <= T.OCEAN || (y + 2 < n && tiles.type[idx + 2 * n] <= T.OCEAN))) {
            if (rs >= maxRefl) continue;
            // the same tree and place as the tree sprite itself (see GameRenderer.updateTrees)
            const h = hash2(x, y);
            this.placeReflection(this.reflSprites, rs, treeSpriteFor(t, h), Math.floor(clock / 420) + (h & 3), x * TILE + 8 + ((h % 9) - 4), y * TILE + 14 + (((h >> 4) % 7) - 3) + 1, false, detail * reflAlpha);
            rs++;
          }
        }
      }
    }
    for (let i = rs; i < this.reflSprites.length; i++) this.reflSprites[i].visible = false;
    for (let i = gs; i < this.glintSprites.length; i++) this.glintSprites[i].visible = false;

    let fx = 0;
    let sr = 0;
    for (let i = 0; i < shipN && fx < MAX_SHIP_FX - 3; i++) {
      const o = i * SHIP_FX_STRIDE;
      const x = ships[o];
      const y = ships[o + 1] + 1;
      const dx = ships[o + 2];
      const dy = ships[o + 3];
      if (sr < maxShipRefl) {
        const art = this.shipArt(ships[o + 5], ships[o + 6], ships[o + 7], ships[o + 8], ships[o + 9]);
        this.placeReflection(this.shipReflSprites, sr, art, Math.floor(clock / 420) + i, x, y, ships[o + 4] === 1, reflAlpha);
        sr++;
      }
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
    for (let i = sr; i < this.shipReflSprites.length; i++) this.shipReflSprites[i].visible = false;
  }
}
