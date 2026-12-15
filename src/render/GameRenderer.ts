import { Application, Container, Sprite, Texture, Rectangle } from 'pixi.js';
import { TILE, CHUNK, MAX_UNITS, R, B, T, KINGDOM_COLORS } from '../shared/constants';
import { BX } from '../shared/buildings';
import { seasonTint, seasonValue, BLOOM } from '../shared/calendar';
import type { TileArrays, UnitFrame } from '../shared/protocol';
import { unitKey } from '../shared/look';
import { getBubbleCanvas } from './sprites';
import { UnitAtlas } from './unitAtlas';
import { unitImage, UNIT_CELL_W, UNIT_CELL_H, NEUTRAL_COLOR } from './art/units';
import { shipImg, kingdomHex, SHIP_W, SHIP_H, SHIP_AX, SHIP_AY } from './art/ships';
import { paintChunk, paintOverviewTile, kingdomColors, treeSpriteFor, flagSpotAt, FLAG_SPOT, LIGHT_KINDS, CHUNK_PX, OV } from './art/chunk';
import { paintLiquid, LIQ_FRAMES } from './art/terrain';
import { imgToCanvas } from './art/dom';
import { hash2 } from './art/color';
import { swayOf, swayedImg, SWAY_PAD } from './art/sway';
import { plantSprite } from './art/plants';
import { flagImg, FLAG_KINDS, FLAG_PAD, FLAG_LEVELS, FLAG_PHASES } from './art/flags';
import { windAt } from './wind';
import { windTuning } from './windTuning';
import { qualityOf } from './quality';
import type { QualityProfile } from './quality';
import { newSky, skyAtDay, layerTint, mulRgb, easeDay, SKY_START } from './sky';
import { SwayAtlas } from './swayAtlas';
import { SeasonFx } from './seasonFx';
import { WaterFx, SHIP_FX_STRIDE } from './waterFx';
import type { Img, Sprite as ArtSprite } from './art/img';

export interface RendererCallbacks {
  onTap: (tx: number, ty: number) => void;
  onStroke: (tx: number, ty: number, first: boolean) => void;
  onStrokeEnd: () => void;
}

interface Ptr {
  x: number;
  y: number;
}

const MAX_ZOOM = 6;
// Three zoom stages: far (flat overview map), middle (full map art and units) and near (work bubbles).
// Neighbouring stages fade into each other between FADE_START and FADE_END.
const FADE_START = 0.4;
const FADE_END = 0.58;
const NEAR_ZOOM = 1.6;
// art pixels walked per walking frame, so feet do not slide
const STRIDE = 6;
// unit kinds from this number up are ships
const FIRST_SHIP = 7;
const MAX_LIVE_CHUNKS = 110;
const PAINT_BUDGET_MS = 9;
// the sea and lava are drawn at half size, with a few animation frames played in this order
const LQ = CHUNK_PX / 2;
const LIQ_ORDER = [0, 1, 2, 1];
const LIQ_FRAME_MS = 420;
const SWAY_ATLAS = 1536;
// every plant that sways also has this many extra frames each way, for the strong end of the wind slider
const EXTRA_SWAY = 2;
// a flag cloth moves on to its next frame this often (ms of wind time)
const FLAG_FRAME_MS = 190;

// How much of its own color each layer keeps at night (0 = fully darkened by the sky, 1 = not darkened).
// The ground and the sea must match, or a seam shows where the land layer meets the water.
const KEEP_OVERVIEW = 0.3;
const KEEP_WATER_FX = 0.45;
const KEEP_FLAGS = 0.25;
const KEEP_UNITS = 0.3;
const KEEP_SMOKE = 0.2;
// snow, leaves and petals stay fairly bright at night
const KEEP_SEASON_FX = 0.45;

// the glow of each kind of light: color, and how bright it gets at night (see LIGHT in art/chunk.ts)
const LIGHT_COLORS = [[255, 200, 110], [255, 120, 45], [255, 170, 70], [225, 235, 255]];
const LIGHT_BRIGHT = [0.7, 0.9, 0.85, 0.55];
// forges and torches flicker more than windows
const LIGHT_FLICKER = [0.08, 0.2, 0.25, 0.05];

interface PlantGround {
  chance: number;
  kinds: number[];
}

// what grows on the ground besides trees: chance per tile in thousandths, and the kinds to choose from (see art/plants.ts)
const GRASS_PLANTS: PlantGround = { chance: 130, kinds: [0, 1, 2, 3, 4, 4, 4] };
const FOREST_PLANTS: PlantGround = { chance: 60, kinds: [4, 4, 0] };
const SAVANNA_PLANTS: PlantGround = { chance: 150, kinds: [5, 5, 5, 3] };
const JUNGLE_PLANTS: PlantGround = { chance: 90, kinds: [7, 9, 7] };
const AUTUMN_PLANTS: PlantGround = { chance: 90, kinds: [6, 6, 3] };
const TUNDRA_PLANTS: PlantGround = { chance: 80, kinds: [8, 8, 6] };

function plantsFor(t: number): PlantGround | null {
  if (t === T.GRASS) return GRASS_PLANTS;
  if (t === T.FOREST) return FOREST_PLANTS;
  if (t === T.SAVANNA) return SAVANNA_PLANTS;
  if (t === T.JUNGLE) return JUNGLE_PLANTS;
  if (t === T.AUTUMN) return AUTUMN_PLANTS;
  if (t === T.TUNDRA) return TUNDRA_PLANTS;
  return null;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class GameRenderer {
  private app = new Application();
  private host: HTMLElement | null = null;
  private root = new Container();
  private overviewLayer = new Container();
  private liquidLayer = new Container();
  private waterLayer = new Container();
  private chunkLayer = new Container();
  private flowerLayer = new Container();
  private flagLayer = new Container();
  private treeLayer = new Container();
  private unitLayer = new Container();
  private smokeLayer = new Container();
  private lightLayer = new Container();
  private bubbleLayer = new Container();
  // snow, leaves and petals: drawn over the whole screen, not on the map
  private seasonLayer = new Container();
  private seasonFx: SeasonFx | null = null;
  // the simulation clock the seasons follow
  private tick = 0;
  private tiles: TileArrays | null = null;
  private kmeta = new Int8Array(0);
  private kcol: number[] = [];
  private chunksN = 0;
  private chunkTex: (Texture | null)[] = [];
  private chunkCanvas: (HTMLCanvasElement | null)[] = [];
  private chunkSprite: (Sprite | null)[] = [];
  private chunkLights: (number[] | null)[] = [];
  private chunkDirty: Uint8Array = new Uint8Array(0);
  private chunkSeen: Float64Array = new Float64Array(0);
  private chunkLive: Uint8Array = new Uint8Array(0);
  private liqTex: (Texture[] | null)[] = [];
  private liqCanvas: (HTMLCanvasElement[] | null)[] = [];
  private liqSprite: (Sprite | null)[] = [];
  private liqDirty: Uint8Array = new Uint8Array(0);
  private liqBufs: Uint32Array[] = [];
  private liqData: ImageData[] = [];
  private liveChunks = 0;
  private paintBuf = new Uint32Array(CHUNK_PX * CHUNK_PX);
  private paintData: ImageData | null = null;
  private ovBuf = new Uint32Array(0);
  private ovCanvas: HTMLCanvasElement | null = null;
  private ovTex: Texture | null = null;
  private ovSprite: Sprite | null = null;
  private ovSize = 0;
  private ovDirty = false;
  private ovBox = [0, 0, 0, 0];
  private ovLast = 0;
  private atlas: UnitAtlas | null = null;
  private atlasTex: Texture | null = null;
  private unitTex = new Map<number, Texture>();
  private atlasResets = 0;
  private shipAtlas: UnitAtlas | null = null;
  private shipAtlasTex: Texture | null = null;
  private shipTex = new Map<number, Texture>();
  private shipResets = 0;
  private bubbleTex: Record<number, Texture> = {};
  private swayAtlas: SwayAtlas | null = null;
  private swayAtlasTex: Texture | null = null;
  private swayFrames = new Map<ArtSprite, Texture[]>();
  private flagTex = new Map<number, Texture>();
  private lightTex: Texture[] = [];
  private waterFx: WaterFx | null = null;
  // what the water effects need to know about every ship in view this frame (see SHIP_FX_STRIDE in waterFx.ts)
  private shipFx: number[] = [];
  private shipFxN = 0;
  // the wind's own clock: it runs at the wind speed setting, so changing the slider never makes the gusts jump
  private windClock = 0;
  private lastWindAt = 0;
  // the time of day (0-1) that runs by itself, the time of day shown (it follows the first one, or a day or night the player chose), and the sky it gives
  private skyDay = SKY_START;
  private skyShown = SKY_START;
  private sky = newSky();
  // the quality preset in use, and the resolution cap the screen was last set to
  private q: QualityProfile = qualityOf('medium');
  private resApplied = 1;
  private smokeTex: Texture | null = null;
  private treeSprites: Sprite[] = [];
  private plantSprites: Sprite[] = [];
  private flagSprites: Sprite[] = [];
  private lightSprites: Sprite[] = [];
  private smokeSprites: Sprite[] = [];
  private unitSprites: Sprite[] = [];
  private bubbleSprites: Sprite[] = [];
  private walkAcc = new Float32Array(MAX_UNITS);
  private lastRX = new Float32Array(MAX_UNITS);
  private lastRY = new Float32Array(MAX_UNITS);
  private frame: UnitFrame | null = null;
  private curX = new Float32Array(MAX_UNITS);
  private curY = new Float32Array(MAX_UNITS);
  private prevX = new Float32Array(MAX_UNITS);
  private prevY = new Float32Array(MAX_UNITS);
  private seen = new Uint8Array(MAX_UNITS);
  private frameTime = 0;
  private frameGap = 60;
  private camX = 0;
  private camY = 0;
  private zoom = 1;
  private minZoom = 0.1;
  private ptrs: Record<number, Ptr> = {};
  private downPos: Ptr | null = null;
  private downTime = 0;
  private moved = false;
  private strokeOn = false;
  private lastStroke = 0;
  private lastTile = -1;
  private lastMid: Ptr = { x: 0, y: 0 };
  private lastDist = 0;
  private lastGesture = 0;
  private gestureLock = false;
  private cb: RendererCallbacks;
  private cursor: HTMLDivElement | null = null;
  private brushRadius = 1;
  mode: 'pan' | 'brush' = 'pan';
  private destroyed = false;

  constructor(cb: RendererCallbacks) {
    this.cb = cb;
  }

  async init(host: HTMLElement, maxResolution: number): Promise<void> {
    this.host = host;
    this.resApplied = maxResolution;
    await this.app.init({
      resizeTo: host,
      background: '#25508f',
      antialias: false,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, maxResolution),
    });
    if (this.destroyed) return;
    host.appendChild(this.app.canvas);
    this.app.canvas.style.touchAction = 'none';
    this.app.canvas.style.imageRendering = 'pixelated';
    // lights add their glow to what is under them, and are not tinted by the sky
    this.lightLayer.blendMode = 'add';
    this.root.addChild(this.overviewLayer);
    this.root.addChild(this.liquidLayer);
    this.root.addChild(this.waterLayer);
    this.root.addChild(this.chunkLayer);
    this.root.addChild(this.flowerLayer);
    this.root.addChild(this.flagLayer);
    this.root.addChild(this.treeLayer);
    this.root.addChild(this.unitLayer);
    this.root.addChild(this.smokeLayer);
    this.root.addChild(this.lightLayer);
    this.root.addChild(this.bubbleLayer);
    this.app.stage.addChild(this.root);
    this.app.stage.addChild(this.seasonLayer);
    this.seasonFx = new SeasonFx(this.seasonLayer);

    this.atlas = new UnitAtlas(1536, UNIT_CELL_W, UNIT_CELL_H);
    this.atlasTex = Texture.from(this.atlas.canvas);
    this.atlasTex.source.scaleMode = 'nearest';
    this.shipAtlas = new UnitAtlas(1024, SHIP_W, SHIP_H);
    this.shipAtlasTex = Texture.from(this.shipAtlas.canvas);
    this.shipAtlasTex.source.scaleMode = 'nearest';
    this.swayAtlas = new SwayAtlas(SWAY_ATLAS);
    this.swayAtlasTex = Texture.from(this.swayAtlas.canvas);
    this.swayAtlasTex.source.scaleMode = 'nearest';
    this.waterFx = new WaterFx(this.waterLayer, (img) => this.frameTexture(img));
    for (let k = 0; k < LIGHT_KINDS; k++) this.lightTex.push(this.makeLightTexture(LIGHT_COLORS[k]));
    for (let code = 1; code <= 6; code++) {
      const t = Texture.from(getBubbleCanvas(code));
      t.source.scaleMode = 'nearest';
      this.bubbleTex[code] = t;
    }
    this.paintData = new ImageData(new Uint8ClampedArray(this.paintBuf.buffer), CHUNK_PX, CHUNK_PX);
    for (let k = 0; k < LIQ_FRAMES; k++) {
      const buf = new Uint32Array(LQ * LQ);
      this.liqBufs.push(buf);
      this.liqData.push(new ImageData(new Uint8ClampedArray(buf.buffer), LQ, LQ));
    }
    // a small round puff for chimney smoke
    const puff = document.createElement('canvas');
    puff.width = 8;
    puff.height = 8;
    const pctx = puff.getContext('2d') as CanvasRenderingContext2D;
    pctx.fillStyle = 'rgba(232,228,238,0.95)';
    pctx.beginPath();
    pctx.arc(4, 4, 3, 0, Math.PI * 2);
    pctx.fill();
    this.smokeTex = Texture.from(puff);
    this.smokeTex.source.scaleMode = 'nearest';
    this.cursor = document.createElement('div');
    this.cursor.style.cssText = 'position:absolute;pointer-events:none;border:2px solid rgba(255,255,255,.85);border-radius:50%;display:none;box-sizing:border-box;transform:translate(-50%,-50%);z-index:2';
    host.appendChild(this.cursor);
    this.attachInput(this.app.canvas as HTMLCanvasElement);
    this.app.ticker.add(() => this.update());
  }

  // the time of day on screen right now (0-1, see sky.ts), for the clock in the interface
  getDay(): number {
    return this.sky.day;
  }

  // frames per second the map is drawing right now
  getFps(): number {
    return this.app.ticker.FPS;
  }

  // the simulation clock, which sets the season; the game screen passes it on with every frame
  setTick(tick: number): void {
    this.tick = tick;
  }

  // switches the drawing resolution while the game runs, when the quality preset changes
  private applyResolution(cap: number): void {
    this.resApplied = cap;
    const res = Math.min(window.devicePixelRatio || 1, cap);
    try {
      if (this.app.renderer.resolution === res) return;
      this.app.renderer.resolution = res;
      this.app.renderer.resize(this.app.screen.width, this.app.screen.height);
    } catch (err) {
      // keep the old resolution if the renderer refuses to change it
    }
  }

  // a soft round glow, bright in the middle and fading to nothing at the edge
  private makeLightTexture(rgb: number[]): Texture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    const col = rgb[0] + ',' + rgb[1] + ',' + rgb[2];
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(' + col + ',0.95)');
    g.addColorStop(0.3, 'rgba(' + col + ',0.45)');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return Texture.from(c);
  }

  setTiles(tiles: TileArrays, kmeta: Int8Array): void {
    this.tiles = tiles;
    this.kmeta = kmeta;
    this.kcol = kingdomColors(kmeta);
    this.chunksN = Math.ceil(tiles.size / CHUNK);
    const total = this.chunksN * this.chunksN;
    for (let i = 0; i < this.chunkSprite.length; i++) this.dropChunk(i);
    this.chunkTex = new Array(total).fill(null);
    this.chunkCanvas = new Array(total).fill(null);
    this.chunkSprite = new Array(total).fill(null);
    this.chunkLights = new Array(total).fill(null);
    this.chunkDirty = new Uint8Array(total).fill(1);
    this.chunkSeen = new Float64Array(total);
    this.chunkLive = new Uint8Array(total);
    this.liqTex = new Array(total).fill(null);
    this.liqCanvas = new Array(total).fill(null);
    this.liqSprite = new Array(total).fill(null);
    this.liqDirty = new Uint8Array(total).fill(1);
    this.liveChunks = 0;
    this.buildOverview();
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.minZoom = Math.max(0.08, (Math.min(w, h) / (tiles.size * TILE)) * 0.9);
    this.zoom = Math.max(this.minZoom, 1.5);
    this.camX = (tiles.size * TILE) / 2;
    this.camY = (tiles.size * TILE) / 2;
  }

  private buildOverview(): void {
    const t = this.tiles as TileArrays;
    const n = t.size;
    this.ovSize = n * OV;
    this.ovBuf = new Uint32Array(this.ovSize * this.ovSize);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) paintOverviewTile(this.ovBuf, this.ovSize, t, x, y, this.kcol);
    if (this.ovSprite) {
      this.overviewLayer.removeChild(this.ovSprite);
      this.ovSprite.destroy();
      if (this.ovTex) this.ovTex.destroy(true);
    }
    this.ovCanvas = document.createElement('canvas');
    this.ovCanvas.width = this.ovSize;
    this.ovCanvas.height = this.ovSize;
    const ctx = this.ovCanvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(this.ovBuf.buffer), this.ovSize, this.ovSize), 0, 0);
    this.ovTex = Texture.from(this.ovCanvas);
    this.ovTex.source.scaleMode = 'nearest';
    this.ovSprite = new Sprite(this.ovTex);
    this.ovSprite.scale.set(TILE / OV);
    this.overviewLayer.addChild(this.ovSprite);
    this.ovDirty = false;
  }

  applyPatches(patches: Int32Array, kmeta: Int8Array): void {
    const t = this.tiles;
    if (!t) return;
    if (kmeta.length !== this.kmeta.length) this.kcol = kingdomColors(kmeta);
    this.kmeta = kmeta;
    const n = t.size;
    for (let i = 0; i < patches.length; i += 6) {
      const idx = patches[i];
      const oldType = t.type[idx];
      t.type[idx] = patches[i + 1];
      t.res[idx] = patches[i + 2];
      t.bld[idx] = patches[i + 3];
      t.bvar[idx] = patches[i + 4];
      t.owner[idx] = patches[i + 5];
      const x = idx % n;
      const y = (idx - x) / n;
      const c0 = Math.max(0, Math.floor((x - 18) / CHUNK));
      const c1 = Math.min(this.chunksN - 1, Math.floor((x + 3) / CHUNK));
      const r0 = Math.max(0, Math.floor((y - 19) / CHUNK));
      const r1 = Math.min(this.chunksN - 1, Math.floor((y + 1) / CHUNK));
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) this.chunkDirty[cy * this.chunksN + cx] = 1;
      if (oldType !== patches[i + 1]) {
        // the sea and lava layer only depends on the ground, so it is repainted only when the ground changes
        const l0 = Math.max(0, Math.floor((x - 6) / CHUNK));
        const l1 = Math.min(this.chunksN - 1, Math.floor((x + 6) / CHUNK));
        const m0 = Math.max(0, Math.floor((y - 6) / CHUNK));
        const m1 = Math.min(this.chunksN - 1, Math.floor((y + 6) / CHUNK));
        for (let cy = m0; cy <= m1; cy++) for (let cx = l0; cx <= l1; cx++) this.liqDirty[cy * this.chunksN + cx] = 1;
      }
      paintOverviewTile(this.ovBuf, this.ovSize, t, x, y, this.kcol);
      this.touchOverview(x, y);
    }
  }

  private touchOverview(x: number, y: number): void {
    const b = this.ovBox;
    if (!this.ovDirty) {
      b[0] = x;
      b[1] = y;
      b[2] = x;
      b[3] = y;
      this.ovDirty = true;
    } else {
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], y);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], y);
    }
  }

  private flushOverview(now: number): void {
    if (!this.ovDirty || !this.ovCanvas || now - this.ovLast < 250) return;
    const b = this.ovBox;
    const x0 = Math.max(0, b[0] - 1) * OV;
    const y0 = Math.max(0, b[1] - 1) * OV;
    const x1 = Math.min(this.ovSize / OV, b[2] + 2) * OV;
    const y1 = Math.min(this.ovSize / OV, b[3] + 2) * OV;
    const ctx = this.ovCanvas.getContext('2d') as CanvasRenderingContext2D;
    const data = new ImageData(new Uint8ClampedArray(this.ovBuf.buffer), this.ovSize, this.ovSize);
    ctx.putImageData(data, 0, 0, x0, y0, x1 - x0, y1 - y0);
    if (this.ovTex) this.ovTex.source.update();
    this.ovDirty = false;
    this.ovLast = now;
  }

  applyFrame(f: UnitFrame): void {
    const now = performance.now();
    this.frameGap = Math.max(30, Math.min(200, now - this.frameTime));
    this.frameTime = now;
    const seenNow = new Uint8Array(MAX_UNITS);
    for (let k = 0; k < f.n; k++) {
      const id = f.id[k];
      if (this.seen[id]) {
        this.prevX[id] = this.curX[id];
        this.prevY[id] = this.curY[id];
      } else {
        this.prevX[id] = f.x[k];
        this.prevY[id] = f.y[k];
      }
      this.curX[id] = f.x[k];
      this.curY[id] = f.y[k];
      seenNow[id] = 1;
    }
    this.seen = seenNow;
    this.frame = f;
  }

  centerOn(tx: number, ty: number, zoom?: number): void {
    this.camX = tx * TILE;
    this.camY = ty * TILE;
    if (zoom) this.zoom = Math.max(this.minZoom, Math.min(MAX_ZOOM, zoom));
  }

  setBrush(radius: number): void {
    this.brushRadius = radius;
  }

  // screen position (css pixels inside the map host) to tile coordinates; independent of the last drawn frame
  tileAt(sx: number, sy: number): number[] {
    const wx = this.camX + (sx - this.app.screen.width / 2) / this.zoom;
    const wy = this.camY + (sy - this.app.screen.height / 2) / this.zoom;
    return [wx / TILE, wy / TILE];
  }

  private markLive(i: number): void {
    if (this.chunkLive[i] === 0) {
      this.chunkLive[i] = 1;
      this.liveChunks++;
    }
  }

  private dropLiquid(i: number): void {
    const ls = this.liqSprite[i];
    const lt = this.liqTex[i];
    if (ls) {
      this.liquidLayer.removeChild(ls);
      ls.destroy();
    }
    if (lt) for (const t of lt) t.destroy(true);
    this.liqSprite[i] = null;
    this.liqTex[i] = null;
    this.liqCanvas[i] = null;
    this.liqDirty[i] = 1;
  }

  private dropChunk(i: number): void {
    const s = this.chunkSprite[i];
    const t = this.chunkTex[i];
    if (s) {
      this.chunkLayer.removeChild(s);
      s.destroy();
    }
    if (t) t.destroy(true);
    this.chunkSprite[i] = null;
    this.chunkTex[i] = null;
    this.chunkCanvas[i] = null;
    this.chunkLights[i] = null;
    this.chunkDirty[i] = 1;
    this.dropLiquid(i);
    if (this.chunkLive[i] === 1) {
      this.chunkLive[i] = 0;
      this.liveChunks--;
    }
  }

  private paintOne(i: number): void {
    const tiles = this.tiles as TileArrays;
    const cx = i % this.chunksN;
    const cy = Math.floor(i / this.chunksN);
    const lights: number[] = [];
    paintChunk(this.paintBuf, tiles, cx, cy, this.kmeta, lights);
    this.chunkLights[i] = lights;
    let blank = true;
    for (let k = 0; k < this.paintBuf.length; k++) {
      if (this.paintBuf[k] !== 0) {
        blank = false;
        break;
      }
    }
    let tex = this.chunkTex[i];
    if (!tex) {
      // open sea has nothing in the land layer: the sea layer underneath is all there is
      if (blank) {
        this.chunkDirty[i] = 0;
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = CHUNK_PX;
      canvas.height = CHUNK_PX;
      (canvas.getContext('2d') as CanvasRenderingContext2D).putImageData(this.paintData as ImageData, 0, 0);
      tex = Texture.from(canvas);
      tex.source.scaleMode = 'nearest';
      this.chunkTex[i] = tex;
      this.chunkCanvas[i] = canvas;
      const s = new Sprite(tex);
      s.position.set(cx * CHUNK_PX, cy * CHUNK_PX);
      this.chunkSprite[i] = s;
      this.chunkLayer.addChild(s);
      this.markLive(i);
    } else {
      const canvas = this.chunkCanvas[i] as HTMLCanvasElement;
      (canvas.getContext('2d') as CanvasRenderingContext2D).putImageData(this.paintData as ImageData, 0, 0);
      tex.source.update();
    }
    this.chunkDirty[i] = 0;
  }

  private paintLiquidOne(i: number): void {
    const tiles = this.tiles as TileArrays;
    const cx = i % this.chunksN;
    const cy = Math.floor(i / this.chunksN);
    const has = paintLiquid(tiles, cx, cy, this.liqBufs);
    if (!has) {
      this.dropLiquid(i);
      this.liqDirty[i] = 0;
      return;
    }
    const texs = this.liqTex[i];
    const canvases = this.liqCanvas[i];
    if (!texs || !canvases) {
      const newTex: Texture[] = [];
      const newCanvases: HTMLCanvasElement[] = [];
      for (let k = 0; k < LIQ_FRAMES; k++) {
        const canvas = document.createElement('canvas');
        canvas.width = LQ;
        canvas.height = LQ;
        (canvas.getContext('2d') as CanvasRenderingContext2D).putImageData(this.liqData[k], 0, 0);
        const tex = Texture.from(canvas);
        tex.source.scaleMode = 'nearest';
        newTex.push(tex);
        newCanvases.push(canvas);
      }
      this.liqTex[i] = newTex;
      this.liqCanvas[i] = newCanvases;
      const s = new Sprite(newTex[0]);
      s.position.set(cx * CHUNK_PX, cy * CHUNK_PX);
      s.scale.set(2);
      this.liqSprite[i] = s;
      this.liquidLayer.addChild(s);
      this.markLive(i);
    } else {
      for (let k = 0; k < LIQ_FRAMES; k++) {
        (canvases[k].getContext('2d') as CanvasRenderingContext2D).putImageData(this.liqData[k], 0, 0);
        texs[k].source.update();
      }
    }
    this.liqDirty[i] = 0;
  }

  // whole-pixel zoom steps keep the pixel art crisp once a gesture is over
  private snapZoom(): number {
    const dpr = this.app.renderer.resolution;
    const device = this.zoom * dpr;
    if (device < 1.5) return this.zoom;
    return Math.round(device) / dpr;
  }

  private update(): void {
    const tiles = this.tiles;
    if (!tiles) return;
    const now = performance.now();
    // the quality preset can change at any time from the settings
    const q = qualityOf(windTuning.quality);
    this.q = q;
    if (q.resolution !== this.resApplied) this.applyResolution(q.resolution);
    const dt = this.lastWindAt > 0 ? Math.min(100, now - this.lastWindAt) : 0;
    this.lastWindAt = now;
    this.windClock += dt * windTuning.speed;
    // The day runs in real time while the time is on auto. The time shown follows it, or the day or night the player chose,
    // sweeping through dawn or dusk on the way. A day length of 0 keeps it noon.
    const mode = windTuning.timeMode;
    if (mode === 'auto' && windTuning.dayMinutes > 0) this.skyDay = (this.skyDay + dt / (windTuning.dayMinutes * 60000)) % 1;
    const target = mode === 'day' ? 0.5 : mode === 'night' ? 0 : windTuning.dayMinutes > 0 ? this.skyDay : 0.5;
    this.skyShown = easeDay(this.skyShown, target, dt);
    const sky = skyAtDay(this.skyShown, this.sky);
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    if (Object.keys(this.ptrs).length === 0 && now - this.lastGesture > 250) {
      const snapped = Math.min(MAX_ZOOM, this.snapZoom());
      if (Math.abs(snapped - this.zoom) > 0.002) this.zoom += (snapped - this.zoom) * 0.3;
    }
    this.zoom = Math.max(this.minZoom, Math.min(MAX_ZOOM, this.zoom));
    const span = tiles.size * TILE;
    this.camX = Math.max(0, Math.min(span, this.camX));
    this.camY = Math.max(0, Math.min(span, this.camY));
    this.root.scale.set(this.zoom);
    this.root.position.set(w / 2 - this.camX * this.zoom, h / 2 - this.camY * this.zoom);

    // every layer is lit by the sky on its own: the ground and the sea fully, people, flags and glints keep part of their color;
    // the land, the sea and the plants are also tinted by the season (the ground and the sea always get the same tint, so no seam shows)
    const amb = sky.ambient;
    const land = mulRgb(amb, seasonTint(this.tick));
    this.overviewLayer.tint = layerTint(land, KEEP_OVERVIEW);
    this.liquidLayer.tint = land;
    this.chunkLayer.tint = land;
    this.waterLayer.tint = layerTint(land, KEEP_WATER_FX);
    this.flowerLayer.tint = land;
    this.flagLayer.tint = layerTint(amb, KEEP_FLAGS);
    this.treeLayer.tint = land;
    this.unitLayer.tint = layerTint(amb, KEEP_UNITS);
    this.smokeLayer.tint = layerTint(amb, KEEP_SMOKE);
    this.seasonLayer.tint = layerTint(amb, KEEP_SEASON_FX);

    // far stage shows only the overview, the middle stage fades the full map art in over it
    const fade = clamp01((this.zoom - FADE_START) / (FADE_END - FADE_START));
    const showChunks = fade > 0;
    this.chunkLayer.visible = showChunks;
    this.chunkLayer.alpha = fade;
    this.liquidLayer.visible = showChunks;
    this.liquidLayer.alpha = fade;
    this.waterLayer.visible = showChunks;
    this.waterLayer.alpha = fade;
    this.treeLayer.visible = showChunks;
    this.treeLayer.alpha = fade;
    this.flagLayer.visible = showChunks;
    this.flagLayer.alpha = fade;
    this.lightLayer.visible = showChunks && sky.night > 0.1;
    this.lightLayer.alpha = fade;
    // small plants only show once you are close enough to see them, and fade away in autumn and winter
    const plantFade = fade * clamp01((this.zoom - 0.8) / 0.3) * seasonValue(this.tick, BLOOM);
    this.flowerLayer.visible = plantFade > 0.01;
    this.flowerLayer.alpha = plantFade;
    this.overviewLayer.visible = fade < 1;
    const vx0 = this.camX - w / 2 / this.zoom;
    const vy0 = this.camY - h / 2 / this.zoom;
    const vx1 = this.camX + w / 2 / this.zoom;
    const vy1 = this.camY + h / 2 / this.zoom;
    if (showChunks) {
      const c0x = Math.max(0, Math.floor(vx0 / CHUNK_PX));
      const c1x = Math.min(this.chunksN - 1, Math.floor(vx1 / CHUNK_PX));
      const c0y = Math.max(0, Math.floor(vy0 / CHUNK_PX));
      const c1y = Math.min(this.chunksN - 1, Math.floor(vy1 / CHUNK_PX));
      const need: number[] = [];
      const needLiq: number[] = [];
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const i = cy * this.chunksN + cx;
          this.chunkSeen[i] = now;
          if (this.chunkDirty[i]) need.push(i);
          if (this.liqDirty[i]) needLiq.push(i);
        }
      }
      const mx = this.camX / CHUNK_PX;
      const my = this.camY / CHUNK_PX;
      const byDistance = (a: number, b: number): number => Math.hypot((a % this.chunksN) + 0.5 - mx, Math.floor(a / this.chunksN) + 0.5 - my) - Math.hypot((b % this.chunksN) + 0.5 - mx, Math.floor(b / this.chunksN) + 0.5 - my);
      need.sort(byDistance);
      for (const i of need) {
        this.paintOne(i);
        if (performance.now() - now > PAINT_BUDGET_MS) break;
      }
      // the sea layer always gets at least one chunk per frame, so it cannot starve behind busy land chunks
      needLiq.sort(byDistance);
      let paintedLiq = 0;
      for (const i of needLiq) {
        if (paintedLiq > 0 && performance.now() - now > PAINT_BUDGET_MS) break;
        this.paintLiquidOne(i);
        paintedLiq++;
      }
      const lf = LIQ_ORDER[Math.floor(now / LIQ_FRAME_MS) % LIQ_ORDER.length];
      for (let i = 0; i < this.chunkSprite.length; i++) {
        const s = this.chunkSprite[i];
        const ls = this.liqSprite[i];
        if (!s && !ls) continue;
        const cx = i % this.chunksN;
        const cy = Math.floor(i / this.chunksN);
        const vis = cx >= c0x && cx <= c1x && cy >= c0y && cy <= c1y;
        if (s) s.visible = vis;
        if (ls) {
          ls.visible = vis;
          if (vis) ls.texture = (this.liqTex[i] as Texture[])[lf];
        }
      }
      if (this.liveChunks > MAX_LIVE_CHUNKS) this.evict(now);
    }
    this.flushOverview(now);
    this.updateUnits(vx0, vy0, vx1, vy1, now);
    if (showChunks) (this.waterFx as WaterFx).update(tiles, this.kmeta, vx0, vy0, vx1, vy1, this.windClock, sky, clamp01((this.zoom - 0.8) / 0.3), this.shipFx, this.shipFxN);
    this.updatePlants(vx0, vy0, vx1, vy1, this.windClock);
    this.updateFlags(vx0, vy0, vx1, vy1, this.windClock);
    this.updateTrees(vx0, vy0, vx1, vy1, this.windClock);
    this.updateSmoke(vx0, vy0, vx1, vy1, now);
    this.updateLights(vx0, vy0, vx1, vy1, now, sky.night);
    (this.seasonFx as SeasonFx).update(w, h, dt, this.tick, q.particles, windAt(this.camX, this.camY, this.windClock) * windTuning.strength);
    this.flushSway();
  }

  private evict(now: number): void {
    let drop = this.liveChunks - MAX_LIVE_CHUNKS + 8;
    while (drop > 0) {
      let best = -1;
      let bestSeen = now;
      for (let i = 0; i < this.chunkLive.length; i++) {
        if (this.chunkLive[i] === 1 && this.chunkSeen[i] < bestSeen) {
          bestSeen = this.chunkSeen[i];
          best = i;
        }
      }
      if (best < 0 || bestSeen >= now - 500) break;
      this.dropChunk(best);
      drop--;
    }
  }

  // one texture for a frame of a swaying plant, a flag or a water effect: drawn into the shared atlas, or on its own if the atlas is full
  private frameTexture(img: Img): Texture {
    const atlas = this.swayAtlas as SwayAtlas;
    const at = atlas.add(img);
    if (at) return new Texture({ source: (this.swayAtlasTex as Texture).source, frame: new Rectangle(at.x, at.y, img.w, img.h) });
    const t = Texture.from(imgToCanvas(img));
    t.source.scaleMode = 'nearest';
    return t;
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

  private flushSway(): void {
    const atlas = this.swayAtlas;
    if (atlas && atlas.added && this.swayAtlasTex) {
      atlas.added = false;
      this.swayAtlasTex.source.update();
    }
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
  private updateTrees(vx0: number, vy0: number, vx1: number, vy1: number, wind: number): void {
    const t = this.tiles as TileArrays;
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
          if (shown >= this.q.trees) break;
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
  private updatePlants(vx0: number, vy0: number, vx1: number, vy1: number, wind: number): void {
    const t = this.tiles as TileArrays;
    const n = t.size;
    const density = this.q.plantDensity * 100;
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
          if (shown >= this.q.plants) break;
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

  // the waving cloth of the kingdom flags: the wind where the flag stands sets how hard it ripples
  private updateFlags(vx0: number, vy0: number, vx1: number, vy1: number, wind: number): void {
    const t = this.tiles as TileArrays;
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
          if (shown >= this.q.flags) break;
          const ow = FLAG_SPOT.owner;
          const colorIdx = ow >= 0 ? (this.kmeta[ow * 2] || 0) % KINGDOM_COLORS.length : 0;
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

  // the glow of lit windows, forges and torches at night; the painter lists where they are for each chunk
  private updateLights(vx0: number, vy0: number, vx1: number, vy1: number, now: number, night: number): void {
    let shown = 0;
    if (this.lightLayer.visible) {
      const strength = clamp01((night - 0.1) / 0.5);
      const c0x = Math.max(0, Math.floor(vx0 / CHUNK_PX));
      const c1x = Math.min(this.chunksN - 1, Math.floor(vx1 / CHUNK_PX));
      const c0y = Math.max(0, Math.floor(vy0 / CHUNK_PX));
      const c1y = Math.min(this.chunksN - 1, Math.floor(vy1 / CHUNK_PX));
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const list = this.chunkLights[cy * this.chunksN + cx];
          if (!list) continue;
          for (let k = 0; k < list.length; k += 4) {
            const x = list[k];
            const y = list[k + 1];
            if (x < vx0 - 40 || x > vx1 + 40 || y < vy0 - 40 || y > vy1 + 40) continue;
            if (shown >= this.q.lights) break;
            const kind = list[k + 3];
            let s = this.lightSprites[shown];
            if (!s) {
              s = new Sprite();
              s.anchor.set(0.5);
              this.lightLayer.addChild(s);
              this.lightSprites[shown] = s;
            }
            const flick = 1 - LIGHT_FLICKER[kind] * (0.5 + 0.5 * Math.sin(now / (90 + ((k * 7) % 60)) + x * 0.37 + y * 0.21));
            s.texture = this.lightTex[kind];
            s.position.set(x, y);
            s.scale.set((list[k + 2] * 1.7) / 32);
            s.alpha = strength * LIGHT_BRIGHT[kind] * flick;
            s.visible = true;
            shown++;
          }
        }
      }
    }
    for (let i = shown; i < this.lightSprites.length; i++) this.lightSprites[i].visible = false;
  }

  // chimney smoke over bigger houses, the brewery, the smithy and the tavern, once you are zoomed in
  private updateSmoke(vx0: number, vy0: number, vx1: number, vy1: number, now: number): void {
    const t = this.tiles as TileArrays;
    const n = t.size;
    const a = clamp01((this.zoom - 0.9) / 0.4);
    let shown = 0;
    if (a > 0 && this.smokeTex) {
      const x0 = Math.max(0, Math.floor(vx0 / TILE) - 2);
      const x1 = Math.min(n - 1, Math.floor(vx1 / TILE) + 2);
      const y0 = Math.max(0, Math.floor(vy0 / TILE) - 2);
      const y1 = Math.min(n - 1, Math.floor(vy1 / TILE) + 3);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * n + x;
          const b = t.bld[idx];
          if (b === B.NONE || (t.bvar[idx] & 3) !== 0) continue;
          let source = false;
          if (b === B.HOUSE) source = t.bvar[idx] >> 2 >= 1 && (hash2(x, y) & 1) === 0;
          else if (b === BX.BREWERY || b === BX.SMITHY || b === BX.TAVERN) source = true;
          if (!source) continue;
          const h = hash2(x, y);
          for (let k = 0; k < 3; k++) {
            if (shown >= this.q.puffs) break;
            const p = (now / 2400 + k / 3 + (h & 255) / 255) % 1;
            let s = this.smokeSprites[shown];
            if (!s) {
              s = new Sprite(this.smokeTex);
              s.anchor.set(0.5);
              this.smokeLayer.addChild(s);
              this.smokeSprites[shown] = s;
            }
            s.position.set(x * TILE + 23 + p * 6 + Math.sin(p * 6 + (h & 7)) * 1.5, y * TILE + 3 - p * 16);
            s.scale.set(0.5 + p * 0.9);
            s.alpha = (1 - p) * 0.5 * a;
            s.visible = true;
            shown++;
          }
        }
      }
    }
    for (let i = shown; i < this.smokeSprites.length; i++) this.smokeSprites[i].visible = false;
  }

  private unitTexture(kind: number, sex: number, stage: number, role: number, look: number, color: number, frame: number): Texture {
    const atlas = this.atlas as UnitAtlas;
    if (atlas.resets !== this.atlasResets) {
      this.atlasResets = atlas.resets;
      this.unitTex.clear();
    }
    const key = unitKey(kind, sex, stage, role, look, color, frame);
    let tex = this.unitTex.get(key);
    if (!tex) {
      const cell = atlas.get(key, () => unitImage({ kind, sex, stage, role, look, color, frame }));
      if (atlas.resets !== this.atlasResets) {
        this.atlasResets = atlas.resets;
        this.unitTex.clear();
      }
      tex = new Texture({ source: (this.atlasTex as Texture).source, frame: new Rectangle(cell.x, cell.y, UNIT_CELL_W, UNIT_CELL_H) });
      this.unitTex.set(key, tex);
    }
    return tex;
  }

  private shipTexture(kind: number, race: number, color: number, heading: number, frame: number): Texture {
    const atlas = this.shipAtlas as UnitAtlas;
    if (atlas.resets !== this.shipResets) {
      this.shipResets = atlas.resets;
      this.shipTex.clear();
    }
    const key = ((((kind * 4 + race) * 9 + color) * 3 + heading) * 2 + frame) >>> 0;
    let tex = this.shipTex.get(key);
    if (!tex) {
      const cell = atlas.get(key, () => shipImg(kind, race, heading, frame, kingdomHex(color)));
      if (atlas.resets !== this.shipResets) {
        this.shipResets = atlas.resets;
        this.shipTex.clear();
      }
      tex = new Texture({ source: (this.shipAtlasTex as Texture).source, frame: new Rectangle(cell.x, cell.y, SHIP_W, SHIP_H) });
      this.shipTex.set(key, tex);
    }
    return tex;
  }

  private updateUnits(vx0: number, vy0: number, vx1: number, vy1: number, now: number): void {
    const f = this.frame;
    const t = Math.max(0, Math.min(1, (now - this.frameTime) / this.frameGap));
    let shown = 0;
    let bshown = 0;
    this.shipFxN = 0;
    // units fade in with the middle stage, work bubbles with the near stage
    const unitAlpha = clamp01((this.zoom - 0.46) / 0.12);
    const bubbleAlpha = clamp01((this.zoom - (NEAR_ZOOM - 0.1)) / 0.2);
    this.unitLayer.alpha = unitAlpha;
    this.bubbleLayer.alpha = bubbleAlpha;
    const showUnits = unitAlpha > 0;
    const showBubbles = bubbleAlpha > 0;
    if (f && showUnits) {
      for (let k = 0; k < f.n; k++) {
        const id = f.id[k];
        const x = (this.prevX[id] + (this.curX[id] - this.prevX[id]) * t) * TILE;
        const y = (this.prevY[id] + (this.curY[id] - this.prevY[id]) * t) * TILE;
        if (x < vx0 - 30 || x > vx1 + 30 || y < vy0 - 30 || y > vy1 + 40) continue;
        let s = this.unitSprites[shown];
        if (!s) {
          s = new Sprite();
          this.unitLayer.addChild(s);
          this.unitSprites[shown] = s;
        }
        const kind = f.kind[k];
        const kg = f.kingdom[k];
        const flags = f.flags[k];
        if (kind >= FIRST_SHIP) {
          // ships: kingdom color on the sail, race style from the kingdom, heading from the way they are moving
          const meta = kg >= 0 ? kg * 2 : -1;
          const shipColor = meta >= 0 ? this.kmeta[meta] % 8 : NEUTRAL_COLOR;
          const race = meta >= 0 ? this.kmeta[meta + 1] & 3 : 0;
          const dx = this.curX[id] - this.prevX[id];
          const dy = this.curY[id] - this.prevY[id];
          const heading = Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(dy) > 0.01 ? (dy < 0 ? 1 : 2) : 0;
          const shipFrame = (Math.floor(now / 320) + id) & 1;
          const flip = heading === 0 && flags & 1 ? 1 : 0;
          s.texture = this.shipTexture(kind, race, shipColor, heading, shipFrame);
          s.anchor.set(SHIP_AX / SHIP_W, SHIP_AY / SHIP_H);
          s.scale.x = flip ? -1 : 1;
          s.position.set(x, y);
          s.visible = true;
          shown++;
          const o = this.shipFxN * SHIP_FX_STRIDE;
          this.shipFx[o] = x;
          this.shipFx[o + 1] = y;
          this.shipFx[o + 2] = dx;
          this.shipFx[o + 3] = dy;
          this.shipFx[o + 4] = flip;
          this.shipFx[o + 5] = kind;
          this.shipFx[o + 6] = race;
          this.shipFx[o + 7] = shipColor;
          this.shipFx[o + 8] = heading;
          this.shipFx[o + 9] = shipFrame;
          this.shipFxN++;
          continue;
        }
        s.anchor.set(0.5, 1);
        const color = kind < 4 && kg >= 0 ? this.kmeta[kg * 2] % 8 : NEUTRAL_COLOR;
        // frames 0-3 walk (the cycle advances with distance walked), 4-5 are the work swing
        let frame = 0;
        if (flags & 4) {
          frame = 4 + ((Math.floor(now / 260) + id) & 1);
        } else if (flags & 2) {
          const d = Math.min(12, Math.hypot(x - this.lastRX[id], y - this.lastRY[id]));
          this.walkAcc[id] += d;
          frame = Math.floor(this.walkAcc[id] / STRIDE) & 3;
        }
        this.lastRX[id] = x;
        this.lastRY[id] = y;
        s.texture = this.unitTexture(kind, f.sex[k], f.stage[k], f.role[k], f.look[k], color, frame);
        s.visible = true;
        s.position.set(x, y + 2);
        s.scale.x = flags & 1 ? -1 : 1;
        shown++;
        const bub = f.bubble[k];
        if (showBubbles && bub > 0) {
          let b = this.bubbleSprites[bshown];
          if (!b) {
            b = new Sprite();
            b.anchor.set(0.2, 1);
            this.bubbleLayer.addChild(b);
            this.bubbleSprites[bshown] = b;
          }
          b.texture = this.bubbleTex[bub];
          b.visible = true;
          b.position.set(x, y - (f.stage[k] === 0 ? 9 : 14));
          bshown++;
        }
      }
    }
    for (let i = shown; i < this.unitSprites.length; i++) this.unitSprites[i].visible = false;
    for (let i = bshown; i < this.bubbleSprites.length; i++) this.bubbleSprites[i].visible = false;
    const atlas = this.atlas as UnitAtlas;
    if (atlas.added) {
      atlas.added = false;
      (this.atlasTex as Texture).source.update();
    }
    const ships = this.shipAtlas as UnitAtlas;
    if (ships.added) {
      ships.added = false;
      (this.shipAtlasTex as Texture).source.update();
    }
  }

  private attachInput(canvas: HTMLCanvasElement): void {
    const rect = (): DOMRect => (this.host as HTMLElement).getBoundingClientRect();
    const pos = (e: MouseEvent): Ptr => {
      const r = rect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const count = (): number => Object.keys(this.ptrs).length;
    const sw = (): number => this.app.screen.width;
    const sh = (): number => this.app.screen.height;
    // One gesture step: the map point that was under the previous midpoint ends up under the new midpoint.
    const gestureStep = (mid: Ptr, dist: number): void => {
      const wx = this.camX + (this.lastMid.x - sw() / 2) / this.zoom;
      const wy = this.camY + (this.lastMid.y - sh() / 2) / this.zoom;
      if (this.lastDist > 0 && dist > 0) this.zoom = Math.max(this.minZoom, Math.min(MAX_ZOOM, this.zoom * (dist / this.lastDist)));
      this.camX = wx - (mid.x - sw() / 2) / this.zoom;
      this.camY = wy - (mid.y - sh() / 2) / this.zoom;
      this.lastMid = mid;
      this.lastDist = dist;
      this.lastGesture = performance.now();
    };
    const twoFingers = (): { mid: Ptr; dist: number } => {
      const k = Object.keys(this.ptrs);
      const a = this.ptrs[Number(k[0])];
      const b = this.ptrs[Number(k[1])];
      return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const showCursor = (p: Ptr | null): void => {
      const c = this.cursor as HTMLDivElement;
      if (!p || this.mode !== 'brush') {
        c.style.display = 'none';
        return;
      }
      const d = Math.max(8, this.brushRadius * 2 * TILE * this.zoom);
      c.style.display = 'block';
      c.style.width = d + 'px';
      c.style.height = d + 'px';
      c.style.left = p.x + 'px';
      c.style.top = p.y + 'px';
    };

    canvas.addEventListener('pointerdown', (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      const p = pos(e);
      this.ptrs[e.pointerId] = p;
      this.lastGesture = performance.now();
      if (count() === 1) {
        this.downPos = p;
        this.downTime = performance.now();
        this.moved = false;
        this.strokeOn = false;
        this.lastTile = -1;
      } else if (count() === 2) {
        const f = twoFingers();
        this.lastMid = f.mid;
        this.lastDist = f.dist;
        this.strokeOn = false;
        this.moved = true;
        this.gestureLock = true;
      }
      showCursor(p);
    });

    canvas.addEventListener('pointermove', (e: PointerEvent) => {
      const prev = this.ptrs[e.pointerId];
      const p = pos(e);
      if (!prev) {
        showCursor(p);
        return;
      }
      this.ptrs[e.pointerId] = p;
      if (count() >= 2) {
        const f = twoFingers();
        gestureStep(f.mid, f.dist);
        return;
      }
      const dp = this.downPos as Ptr;
      if (!this.moved && Math.hypot(p.x - dp.x, p.y - dp.y) > 6) this.moved = true;
      const wantPan = this.mode === 'pan' || this.gestureLock || e.buttons === 2 || e.buttons === 4;
      if (wantPan) {
        if (this.moved) {
          this.camX -= (p.x - prev.x) / this.zoom;
          this.camY -= (p.y - prev.y) / this.zoom;
          this.lastGesture = performance.now();
        }
      } else if (this.moved) {
        const t = this.tileAt(p.x, p.y);
        const key = Math.floor(t[1]) * 4096 + Math.floor(t[0]);
        const now = performance.now();
        if (!this.strokeOn) {
          this.strokeOn = true;
          this.cb.onStroke(t[0], t[1], true);
          this.lastStroke = now;
          this.lastTile = key;
        } else if (key !== this.lastTile && now - this.lastStroke > 60) {
          this.cb.onStroke(t[0], t[1], false);
          this.lastStroke = now;
          this.lastTile = key;
        }
      }
      showCursor(p);
    });

    const end = (e: PointerEvent): void => {
      const p = this.ptrs[e.pointerId];
      const wasSingle = count() === 1;
      delete this.ptrs[e.pointerId];
      if (!p) return;
      this.lastGesture = performance.now();
      if (count() === 1) {
        const f = this.ptrs[Number(Object.keys(this.ptrs)[0])];
        this.lastMid = f;
        this.lastDist = 0;
      }
      if (wasSingle && !this.moved && performance.now() - this.downTime < 600 && e.type === 'pointerup') {
        const t = this.tileAt(p.x, p.y);
        if (this.mode === 'pan') this.cb.onTap(t[0], t[1]);
        else this.cb.onStroke(t[0], t[1], true);
      }
      if (this.strokeOn) this.cb.onStrokeEnd();
      this.strokeOn = false;
      if (count() === 0) this.gestureLock = false;
      if (e.pointerType !== 'mouse') showCursor(null);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => showCursor(null));
    canvas.addEventListener('contextmenu', (e: Event) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        const p = pos(e);
        this.lastMid = p;
        this.lastDist = 1;
        gestureStep(p, e.deltaY < 0 ? 1.15 : 1 / 1.15);
        this.lastDist = 0;
      },
      { passive: false },
    );
  }

  destroy(): void {
    this.destroyed = true;
    try {
      this.app.destroy(true, { children: true, texture: true });
    } catch (err) {
      // renderer may not be initialised yet
    }
    if (this.cursor && this.cursor.parentElement) this.cursor.parentElement.removeChild(this.cursor);
  }
}
