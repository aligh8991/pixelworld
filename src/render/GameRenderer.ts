import { Application, Container, Sprite, Texture } from 'pixi.js';
import { TILE, CHUNK } from '../shared/constants';
import type { TileArrays, UnitFrame } from '../shared/protocol';
import { UnitLayer } from './unitLayer';
import { paintChunk, paintOverviewTile, kingdomColors, CHUNK_PX, OV } from './art/chunk';
import { paintLiquid, LIQ_FRAMES } from './art/terrain';
import { windTuning } from './windTuning';
import { qualityOf } from './quality';
import { newSky, skyAtDay, layerTint, easeDay, SKY_START } from './sky';
import { WaterFx } from './waterFx';
import { WeatherFx } from './weatherFx';
import { Camera } from './camera';
import { MapInput } from './mapInput';
import type { RendererCallbacks } from './mapInput';
import { PlantLayers } from './plantLayers';
import { NightLights } from './nightLights';
import { ChimneySmoke } from './chimneySmoke';
import { MAX_ZOOM, FADE_START, FADE_END, KEEP_OVERVIEW, KEEP_WATER_FX, KEEP_FLAGS, KEEP_UNITS, KEEP_SMOKE, KEEP_WEATHER, clamp01 } from './rendererConfig';

export type { RendererCallbacks };

const MAX_LIVE_CHUNKS = 110;
const PAINT_BUDGET_MS = 9;
// the sea and lava are drawn at half size, with a few animation frames played in this order
const LQ = CHUNK_PX / 2;
const LIQ_ORDER = [0, 1, 2, 1];
const LIQ_FRAME_MS = 420;

// The map on screen. It builds the layers, paints the land and sea chunks and the flat overview, runs the sky and its lighting, and every frame
// tells the modules that draw the rest what is in view: the people (unitLayer.ts), plants, trees and flags (plantLayers.ts), night lights (nightLights.ts),
// chimney smoke (chimneySmoke.ts), water and weather effects. Touch and mouse input is in mapInput.ts, and the camera they share in camera.ts.
export class GameRenderer {
  private app = new Application();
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
  private weatherLayer = new Container();
  private lightLayer = new Container();
  private bubbleLayer = new Container();
  private cam = new Camera();
  private input: MapInput;
  // the parts that are made when the screen starts
  private units: UnitLayer | null = null;
  private plants: PlantLayers | null = null;
  private lights: NightLights | null = null;
  private smoke: ChimneySmoke | null = null;
  private waterFx: WaterFx | null = null;
  private weatherFx: WeatherFx | null = null;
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
  // the rain clouds of the latest frame: six numbers each (see FromWorker in shared/protocol.ts)
  private clouds = new Float32Array(0);
  // the wind's own clock: it runs at the wind speed setting, so changing the slider never makes the gusts jump
  private windClock = 0;
  private lastWindAt = 0;
  // the time of day (0-1) that runs by itself, the time of day shown (it follows the first one, or a day or night the player chose), and the sky it gives
  private skyDay = SKY_START;
  private skyShown = SKY_START;
  private sky = newSky();
  // the resolution cap the screen was last set to (the quality preset sets it)
  private resApplied = 1;
  private destroyed = false;

  constructor(cb: RendererCallbacks) {
    this.input = new MapInput(this.cam, cb, () => ({ w: this.app.screen.width, h: this.app.screen.height }));
  }

  // pan: a drag moves the map; brush: a drag paints with the tool
  get mode(): 'pan' | 'brush' {
    return this.input.mode;
  }

  set mode(m: 'pan' | 'brush') {
    this.input.mode = m;
  }

  async init(host: HTMLElement, maxResolution: number): Promise<void> {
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
    // the people are drawn first and the trees over them, so a person who walks between trees always goes behind them
    this.root.addChild(this.unitLayer);
    this.root.addChild(this.treeLayer);
    this.root.addChild(this.smokeLayer);
    this.root.addChild(this.weatherLayer);
    this.root.addChild(this.lightLayer);
    this.root.addChild(this.bubbleLayer);
    this.app.stage.addChild(this.root);

    this.units = new UnitLayer(this.unitLayer, this.bubbleLayer);
    const plants = new PlantLayers(this.treeLayer, this.flowerLayer, this.flagLayer);
    this.plants = plants;
    // the water effects share the atlas of the plants
    this.waterFx = new WaterFx(this.waterLayer, (img) => plants.frameTexture(img));
    this.weatherFx = new WeatherFx(this.weatherLayer);
    this.lights = new NightLights(this.lightLayer);
    this.smoke = new ChimneySmoke(this.smokeLayer);
    this.paintData = new ImageData(new Uint8ClampedArray(this.paintBuf.buffer), CHUNK_PX, CHUNK_PX);
    for (let k = 0; k < LIQ_FRAMES; k++) {
      const buf = new Uint32Array(LQ * LQ);
      this.liqBufs.push(buf);
      this.liqData.push(new ImageData(new Uint8ClampedArray(buf.buffer), LQ, LQ));
    }
    this.input.attach(host, this.app.canvas as HTMLCanvasElement);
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

  // how far the map is zoomed in right now
  getZoom(): number {
    return this.cam.zoom;
  }

  // milliseconds the last screen frame took
  frameMs(): number {
    return this.app.ticker.deltaMS;
  }

  // Other drawing code joins the map here. A layer added with addEffects moves and zooms with the map, lies above the people and
  // below the work bubbles, and is not tinted by the sky. onFrame runs a function on every screen frame, after the map has been drawn.
  addEffects(layer: Container): void {
    this.root.addChildAt(layer, Math.max(0, this.root.children.length - 1));
  }

  removeEffects(layer: Container): void {
    this.root.removeChild(layer);
  }

  onFrame(fn: () => void): void {
    this.app.ticker.add(fn);
  }

  offFrame(fn: () => void): void {
    this.app.ticker.remove(fn);
  }

  // the rain clouds of the latest simulation frame
  setClouds(clouds: Float32Array): void {
    this.clouds = clouds;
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
    this.cam.minZoom = Math.max(0.08, (Math.min(w, h) / (tiles.size * TILE)) * 0.9);
    this.cam.zoom = Math.max(this.cam.minZoom, 1.5);
    this.cam.x = (tiles.size * TILE) / 2;
    this.cam.y = (tiles.size * TILE) / 2;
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
      // the road of the tile rides above the lowest eight bits of the variant (see FromWorker in shared/protocol.ts)
      const road = patches[i + 4] >> 8;
      if (road !== 0 && !t.road) t.road = new Uint8Array(n * n);
      if (t.road) t.road[idx] = road;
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

  // the units of the latest simulation frame
  applyFrame(f: UnitFrame): void {
    if (this.units) this.units.applyFrame(f);
  }

  centerOn(tx: number, ty: number, zoom?: number): void {
    this.cam.x = tx * TILE;
    this.cam.y = ty * TILE;
    if (zoom) this.cam.zoom = Math.max(this.cam.minZoom, Math.min(MAX_ZOOM, zoom));
  }

  setBrush(radius: number): void {
    this.input.setBrush(radius);
  }

  // screen position (css pixels inside the map host) to tile coordinates; independent of the last drawn frame
  tileAt(sx: number, sy: number): number[] {
    return this.input.tileAt(sx, sy);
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
    const device = this.cam.zoom * dpr;
    if (device < 1.5) return this.cam.zoom;
    return Math.round(device) / dpr;
  }

  private update(): void {
    const tiles = this.tiles;
    if (!tiles) return;
    const cam = this.cam;
    const units = this.units as UnitLayer;
    const plants = this.plants as PlantLayers;
    const now = performance.now();
    // the quality preset can change at any time from the settings
    const q = qualityOf(windTuning.quality);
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
    if (!this.input.hasPointers() && now - cam.lastGesture > 250) {
      const snapped = Math.min(MAX_ZOOM, this.snapZoom());
      if (Math.abs(snapped - cam.zoom) > 0.002) cam.zoom += (snapped - cam.zoom) * 0.3;
    }
    cam.zoom = Math.max(cam.minZoom, Math.min(MAX_ZOOM, cam.zoom));
    const span = tiles.size * TILE;
    cam.x = Math.max(0, Math.min(span, cam.x));
    cam.y = Math.max(0, Math.min(span, cam.y));
    this.root.scale.set(cam.zoom);
    this.root.position.set(w / 2 - cam.x * cam.zoom, h / 2 - cam.y * cam.zoom);

    // every layer is lit by the sky on its own: the ground and the sea fully, people, flags and glints keep part of their color
    const amb = sky.ambient;
    this.overviewLayer.tint = layerTint(amb, KEEP_OVERVIEW);
    this.liquidLayer.tint = amb;
    this.chunkLayer.tint = amb;
    this.waterLayer.tint = layerTint(amb, KEEP_WATER_FX);
    this.flowerLayer.tint = amb;
    this.flagLayer.tint = layerTint(amb, KEEP_FLAGS);
    this.treeLayer.tint = amb;
    this.unitLayer.tint = layerTint(amb, KEEP_UNITS);
    this.smokeLayer.tint = layerTint(amb, KEEP_SMOKE);
    this.weatherLayer.tint = layerTint(amb, KEEP_WEATHER);

    // far stage shows only the overview, the middle stage fades the full map art in over it
    const fade = clamp01((cam.zoom - FADE_START) / (FADE_END - FADE_START));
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
    // clouds stay visible when you zoom out, so you can see where it rains
    this.weatherLayer.visible = this.clouds.length > 0;
    this.lightLayer.visible = showChunks && sky.night > 0.1;
    this.lightLayer.alpha = fade;
    // small plants only show once you are close enough to see them
    const plantFade = fade * clamp01((cam.zoom - 0.8) / 0.3);
    this.flowerLayer.visible = plantFade > 0;
    this.flowerLayer.alpha = plantFade;
    this.overviewLayer.visible = fade < 1;
    const vx0 = cam.x - w / 2 / cam.zoom;
    const vy0 = cam.y - h / 2 / cam.zoom;
    const vx1 = cam.x + w / 2 / cam.zoom;
    const vy1 = cam.y + h / 2 / cam.zoom;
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
      const mx = cam.x / CHUNK_PX;
      const my = cam.y / CHUNK_PX;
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
    units.update(vx0, vy0, vx1, vy1, now, cam.zoom, this.kmeta);
    if (showChunks) (this.waterFx as WaterFx).update(tiles, this.kmeta, vx0, vy0, vx1, vy1, this.windClock, sky, clamp01((cam.zoom - 0.8) / 0.3), units.shipFx, units.shipFxN);
    plants.updatePlants(tiles, q, vx0, vy0, vx1, vy1, this.windClock);
    plants.updateFlags(tiles, this.kmeta, q, vx0, vy0, vx1, vy1, this.windClock);
    plants.updateTrees(tiles, q, vx0, vy0, vx1, vy1, this.windClock);
    (this.smoke as ChimneySmoke).update(tiles, q, cam.zoom, vx0, vy0, vx1, vy1, now);
    (this.lights as NightLights).update(this.chunkLights, this.chunksN, q, vx0, vy0, vx1, vy1, now, sky.night);
    if (this.weatherLayer.visible || this.clouds.length === 0) (this.weatherFx as WeatherFx).update(this.clouds, now, q.raindrops);
    plants.flush();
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

  destroy(): void {
    this.destroyed = true;
    try {
      this.app.destroy(true, { children: true, texture: true });
    } catch (err) {
      // renderer may not be initialised yet
    }
    this.input.destroy();
  }
}
