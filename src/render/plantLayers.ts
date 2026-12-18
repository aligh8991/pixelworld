import { Container, Sprite, Texture, Rectangle } from 'pixi.js';
import { TILE, R, B, KINGDOM_COLORS } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import { treeSpriteFor, flagSpotAt, FLAG_SPOT } from './art/chunk';
import { imgToCanvas } from './art/dom';
import { hash2 } from './art/color';
import { swayOf, swayedImg, SWAY_PAD } from './art/sway';
import { plantSprite } from './art/plants';
import { flagImg, FLAG_KINDS, FLAG_PAD, FLAG_LEVELS, FLAG_PHASES } from './art/flags';
import { windAt } from './wind';
import { windTuning } from './windTuning';
import { SwayAtlas } from './swayAtlas';
import { SWAY_ATLAS, EXTRA_SWAY, FLAG_FRAME_MS, plantsFor } from './rendererConfig';
import type { QualityProfile } from './quality';
import type { Img, Sprite as ArtSprite } from './art/img';

// The things on the map that move with the wind: trees (each its own sprite), flowers and tufts of grass, and the cloth of the kingdom flags.
// It owns the atlas that holds every frame of them, and also hands out textures for the water effects, which share the atlas.
export class PlantLayers {
  private atlas = new SwayAtlas(SWAY_ATLAS);
  private atlasTex: Texture;
  private swayFrames = new Map<ArtSprite, Texture[]>();
  private flagTex = new Map<number, Texture>();
  private treeSprites: Sprite[] = [];
  private plantSprites: Sprite[] = [];
  private flagSprites: Sprite[] = [];

  constructor(private treeLayer: Container, private flowerLayer: Container, private flagLayer: Container) {
    this.atlasTex = Texture.from(this.atlas.canvas);
    this.atlasTex.source.scaleMode = 'nearest';
  }

  // one texture for a frame of a swaying plant, a flag or a water effect: drawn into the shared atlas, or on its own if the atlas is full
  frameTexture(img: Img): Texture {
    const at = this.atlas.add(img);
    if (at) return new Texture({ source: this.atlasTex.source, frame: new Rectangle(at.x, at.y, img.w, img.h) });
    const t = Texture.from(imgToCanvas(img));
    t.source.scaleMode = 'nearest';
    return t;
  }

  // sends the frames added since the last call to the graphics card
  flush(): void {
    if (this.atlas.added) {
      this.atlas.added = false;
      this.atlasTex.source.update();
    }
  }

  // the sway frames of one plant, from leaning furthest left to furthest right; stiff plants have a single frame
  private framesFor(art: ArtSprite): Texture[] {
    let frames = this.swayFrames.get(art);
    if (frames) return frames;
    const n = swayOf(art);
    const m = n === 0 ? 0 : n + EXTRA_SWAY;
    frames = [];
    for (let f = -m; f <= m; f++) frames.push(this.frameTexture(swayedImg(art, f)));
    this.swayFrames.set(art, frames);
    return frames;
  }

  // puts a plant sprite on screen, leaning with the wind where it stands; the strength slider scales how far it leans
  private placePlant(s: Sprite, art: ArtSprite, px: number, py: number, wind: number): void {
    const frames = this.framesFor(art);
    const m = (frames.length - 1) / 2;
    const lean = windAt(px, py, wind) * windTuning.strength * swayOf(art);
    const fi = Math.max(-m, Math.min(m, Math.round(lean))) + m;
    s.texture = frames[fi];
    s.anchor.set((art.ax + SWAY_PAD) / (art.img.w + SWAY_PAD * 2), art.ay / art.img.h);
    s.position.set(px, py);
    s.visible = true;
  }

  // every tree is its own sprite, so it can sway a little in the wind
  updateTrees(t: TileArrays, q: QualityProfile, vx0: number, vy0: number, vx1: number, vy1: number, wind: number): void {
    const n = t.size;
    let shown = 0;
    if (this.treeLayer.visible) {
      const x0 = Math.max(0, Math.floor(vx0 / TILE) - 2);
      const x1 = Math.min(n - 1, Math.floor(vx1 / TILE) + 2);
      const y0 = Math.max(0, Math.floor(vy0 / TILE) - 2);
      const y1 = Math.min(n - 1, Math.floor(vy1 / TILE) + 3);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * n + x;
          if (t.res[idx] !== R.TREE || t.bld[idx] !== B.NONE) continue;
          if (shown >= q.trees) break;
          const h = hash2(x, y);
          const art = treeSpriteFor(t.type[idx], h);
          let s = this.treeSprites[shown];
          if (!s) {
            s = new Sprite();
            this.treeLayer.addChild(s);
            this.treeSprites[shown] = s;
          }
          this.placePlant(s, art, x * TILE + 8 + ((h % 9) - 4), y * TILE + 14 + (((h >> 4) % 7) - 3), wind);
          shown++;
        }
      }
    }
    for (let i = shown; i < this.treeSprites.length; i++) this.treeSprites[i].visible = false;
  }

  // flowers and tufts of grass on free ground, swaying with the same wind as the trees; lower quality draws fewer of them
  updatePlants(t: TileArrays, q: QualityProfile, vx0: number, vy0: number, vx1: number, vy1: number, wind: number): void {
    const n = t.size;
    const density = q.plantDensity * 100;
    let shown = 0;
    if (this.flowerLayer.visible) {
      const x0 = Math.max(0, Math.floor(vx0 / TILE) - 1);
      const x1 = Math.min(n - 1, Math.floor(vx1 / TILE) + 1);
      const y0 = Math.max(0, Math.floor(vy0 / TILE) - 1);
      const y1 = Math.min(n - 1, Math.floor(vy1 / TILE) + 2);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * n + x;
          if (t.bld[idx] !== B.NONE || t.res[idx] !== R.NONE) continue;
          const ground = plantsFor(t.type[idx]);
          if (!ground) continue;
          const h = hash2(x * 31 + 7, y * 17 + 3);
          if (h % 1000 >= ground.chance) continue;
          // a fixed share of the plants is left out, always the same ones, so they do not flicker when you move
          if ((h >>> 24) % 100 >= density) continue;
          if (shown >= q.plants) break;
          const art = plantSprite(ground.kinds[(h >>> 10) % ground.kinds.length], (h >>> 14) & 1);
          let s = this.plantSprites[shown];
          if (!s) {
            s = new Sprite();
            this.flowerLayer.addChild(s);
            this.plantSprites[shown] = s;
          }
          this.placePlant(s, art, x * TILE + 2 + ((h >>> 16) % 12), y * TILE + 6 + ((h >>> 20) % 9), wind);
          shown++;
        }
      }
    }
    for (let i = shown; i < this.plantSprites.length; i++) this.plantSprites[i].visible = false;
  }

  // one texture of flag cloth for a kind, kingdom color, wind level and wave phase
  private flagTexture(kind: number, colorIdx: number, level: number, phase: number): Texture {
    const key = ((kind * 16 + colorIdx) * FLAG_LEVELS + level) * FLAG_PHASES + phase;
    let tex = this.flagTex.get(key);
    if (!tex) {
      tex = this.frameTexture(flagImg(kind, KINGDOM_COLORS[colorIdx], level, phase));
      this.flagTex.set(key, tex);
    }
    return tex;
  }

  // the waving cloth of the kingdom flags: the wind where the flag stands sets how hard it ripples; kmeta has the colour of every kingdom
  updateFlags(t: TileArrays, kmeta: Int8Array, q: QualityProfile, vx0: number, vy0: number, vx1: number, vy1: number, wind: number): void {
    const n = t.size;
    let shown = 0;
    if (this.flagLayer.visible) {
      const x0 = Math.max(0, Math.floor(vx0 / TILE) - 3);
      const x1 = Math.min(n - 1, Math.floor(vx1 / TILE) + 3);
      const y0 = Math.max(0, Math.floor(vy0 / TILE) - 1);
      const y1 = Math.min(n - 1, Math.floor(vy1 / TILE) + 4);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (t.bld[y * n + x] === B.NONE || !flagSpotAt(t, x, y)) continue;
          if (shown >= q.flags) break;
          const ow = FLAG_SPOT.owner;
          const colorIdx = ow >= 0 ? (kmeta[ow * 2] || 0) % KINGDOM_COLORS.length : 0;
          const lean = Math.max(0, windAt(FLAG_SPOT.x, FLAG_SPOT.y, wind)) * windTuning.strength;
          const level = lean < 0.15 ? 0 : lean < 0.55 ? 1 : lean < 1 ? 2 : 3;
          const phase = (Math.floor(wind / FLAG_FRAME_MS) + ((x * 7 + y * 3) & 3)) & 3;
          let s = this.flagSprites[shown];
          if (!s) {
            s = new Sprite();
            this.flagLayer.addChild(s);
            this.flagSprites[shown] = s;
          }
          const k = FLAG_KINDS[FLAG_SPOT.kind];
          s.texture = this.flagTexture(FLAG_SPOT.kind, colorIdx, level, phase);
          s.anchor.set(FLAG_PAD / (k.w + FLAG_PAD * 2), FLAG_PAD / (k.h + FLAG_PAD * 2));
          s.position.set(FLAG_SPOT.x, FLAG_SPOT.y);
          s.visible = true;
          shown++;
        }
      }
    }
    for (let i = shown; i < this.flagSprites.length; i++) this.flagSprites[i].visible = false;
  }
}
