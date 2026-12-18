import { Container, Sprite, Texture, Rectangle } from 'pixi.js';
import { TILE, R, B, KINGDOM_COLORS, MAX_UNITS } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import { treeSpriteFor, flagSpotAt, FLAG_SPOT } from './art/chunk';
import { imgToCanvas } from './art/dom';
import { hash2 } from './art/color';
import { swayOf, swayedImg, SWAY_PAD } from './art/sway';
import { plantSprite } from './art/plants';
import { UNIT_CELL_W } from './art/units';
import { flagImg, FLAG_KINDS, FLAG_PAD, FLAG_LEVELS, FLAG_PHASES } from './art/flags';
import { windAt } from './wind';
import { windTuning } from './windTuning';
import { SwayAtlas } from './swayAtlas';
import { SWAY_ATLAS, EXTRA_SWAY, FLAG_FRAME_MS, plantsFor } from './rendererConfig';
import { FEET } from './unitLayer';
import type { QualityProfile } from './quality';
import type { Img, Sprite as ArtSprite } from './art/img';

// a tree whose box touches the box of a tree in front of it that is drawn over the people is drawn over them too, so it never lies on top of that tree
const FRONT_REACH = 70;

// The things on the map that move with the wind: trees (each its own sprite), flowers and tufts of grass, and the cloth of the kingdom flags.
// It owns the atlas that holds every frame of them, and also hands out textures for the water effects, which share the atlas.
// The trees are drawn under the people. A person who stands behind a tree (higher up on the screen than its foot) must be hidden by it,
// so such a tree is drawn a second time in a layer above the people (frontLayer); it covers the person and nothing else changes.
export class PlantLayers {
  private atlas = new SwayAtlas(SWAY_ATLAS);
  private atlasTex: Texture;
  private swayFrames = new Map<ArtSprite, Texture[]>();
  private flagTex = new Map<number, Texture>();
  private treeSprites: Sprite[] = [];
  private plantSprites: Sprite[] = [];
  private flagSprites: Sprite[] = [];
  private frontLayer = new Container();
  private frontReady = false;
  private frontSprites: Sprite[] = [];
  // the boxes (left, right, top, foot) of the trees drawn in front this frame
  private frontRects: number[] = [];
  // where people stand, tile by tile: the first person of a tile, the frame that tile was filled in, and the next person of the same tile
  private feetHead = new Int32Array(0);
  private feetStamp = new Uint32Array(0);
  private feetNext = new Int32Array(MAX_UNITS);
  private stamp = 0;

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

  // the layer above the people is put right behind the layer of the people: they are neighbours in the map, the trees first
  private attachFront(): void {
    const parent = this.treeLayer.parent;
    if (this.frontReady || !parent) return;
    parent.addChildAt(this.frontLayer, parent.getChildIndex(this.treeLayer) + 2);
    this.frontReady = true;
  }

  // files every person in view under the tile they stand on
  private indexFeet(n: number): void {
    if (this.feetHead.length !== n * n) {
      this.feetHead = new Int32Array(n * n);
      this.feetStamp = new Uint32Array(n * n);
      this.stamp = 0;
    }
    this.stamp++;
    for (let i = 0; i < FEET.n; i++) {
      const tx = Math.min(n - 1, Math.max(0, Math.floor(FEET.x[i] / TILE)));
      const ty = Math.min(n - 1, Math.max(0, Math.floor(FEET.y[i] / TILE)));
      const c = ty * n + tx;
      if (this.feetStamp[c] !== this.stamp) {
        this.feetStamp[c] = this.stamp;
        this.feetHead[c] = -1;
      }
      this.feetNext[i] = this.feetHead[c];
      this.feetHead[c] = i;
    }
  }

  // is somebody standing behind the tree (their feet higher on the screen than its foot) with their picture touching the tree's box?
  private personBehind(n: number, x0: number, x1: number, y0: number, y1: number): boolean {
    const half = UNIT_CELL_W / 2;
    const cx0 = Math.max(0, Math.floor((x0 - half) / TILE));
    const cx1 = Math.min(n - 1, Math.floor((x1 + half) / TILE));
    const cy0 = Math.max(0, Math.floor((y0 - 2) / TILE));
    const cy1 = Math.min(n - 1, Math.floor(y1 / TILE));
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const c = cy * n + cx;
        if (this.feetStamp[c] !== this.stamp) continue;
        for (let i = this.feetHead[c]; i !== -1; i = this.feetNext[i]) {
          const fy = FEET.y[i];
          const fx = FEET.x[i];
          if (fy < y1 && fy + 2 > y0 && fx + half > x0 && fx - half < x1) return true;
        }
      }
    }
    return false;
  }

  // does this tree have to be drawn over the people: somebody stands behind it, or it stands in front of a tree that is
  private needsFront(n: number, art: ArtSprite, px: number, py: number): boolean {
    if (FEET.n === 0) return false;
    const x0 = px - art.ax;
    const x1 = x0 + art.img.w;
    const y0 = py - art.ay;
    let front = this.personBehind(n, x0, x1, y0, py);
    if (!front) {
      const r = this.frontRects;
      for (let k = r.length - 4; k >= 0; k -= 4) {
        if (r[k + 3] < py - FRONT_REACH) break;
        if (py >= r[k + 3] && x0 < r[k + 1] && x1 > r[k] && y0 < r[k + 3] && py > r[k + 2]) {
          front = true;
          break;
        }
      }
    }
    if (front) this.frontRects.push(x0, x1, y0, py);
    return front;
  }

  // every tree is its own sprite, so it can sway a little in the wind
  updateTrees(t: TileArrays, q: QualityProfile, vx0: number, vy0: number, vx1: number, vy1: number, wind: number): void {
    const n = t.size;
    let shown = 0;
    let fshown = 0;
    this.attachFront();
    this.frontLayer.visible = this.treeLayer.visible;
    this.frontLayer.alpha = this.treeLayer.alpha;
    this.frontLayer.tint = this.treeLayer.tint;
    if (this.treeLayer.visible) {
      this.indexFeet(n);
      this.frontRects.length = 0;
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
          const px = x * TILE + 8 + ((h % 9) - 4);
          const py = y * TILE + 14 + (((h >> 4) % 7) - 3);
          this.placePlant(s, art, px, py, wind);
          shown++;
          if (this.needsFront(n, art, px, py)) {
            let f = this.frontSprites[fshown];
            if (!f) {
              f = new Sprite();
              this.frontLayer.addChild(f);
              this.frontSprites[fshown] = f;
            }
            f.texture = s.texture;
            f.anchor.set(s.anchor.x, s.anchor.y);
            f.position.set(px, py);
            f.visible = true;
            fshown++;
          }
        }
      }
    }
    for (let i = shown; i < this.treeSprites.length; i++) this.treeSprites[i].visible = false;
    for (let i = fshown; i < this.frontSprites.length; i++) this.frontSprites[i].visible = false;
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
