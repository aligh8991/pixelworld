import { Application, Container, Sprite, Texture, Rectangle } from 'pixi.js';
import { TILE, CHUNK, MAX_UNITS } from '../shared/constants';
import type { TileArrays, UnitFrame } from '../shared/protocol';
import { getBank, UNIT_COLORS } from './sprites';
import { paintChunk, paintOverviewTile, kingdomColors, CHUNK_PX, OV } from './art/chunk';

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
const CHUNK_ZOOM = 0.7;
const MAX_LIVE_CHUNKS = 110;

export class GameRenderer {
  private app = new Application();
  private host: HTMLElement | null = null;
  private root = new Container();
  private overviewLayer = new Container();
  private chunkLayer = new Container();
  private unitLayer = new Container();
  private bubbleLayer = new Container();
  private tiles: TileArrays | null = null;
  private kmeta = new Int8Array(0);
  private kcol: number[] = [];
  private chunksN = 0;
  private chunkCanvas: (HTMLCanvasElement | null)[] = [];
  private chunkTex: (Texture | null)[] = [];
  private chunkSprite: (Sprite | null)[] = [];
  private chunkDirty: Uint8Array = new Uint8Array(0);
  private chunkSeen: Float64Array = new Float64Array(0);
  private liveChunks = 0;
  private paintBuf = new Uint32Array(CHUNK_PX * CHUNK_PX);
  private paintData: ImageData | null = null;
  private ovBuf = new Uint32Array(0);
  private ovCanvas: HTMLCanvasElement | null = null;
  private ovTex: Texture | null = null;
  private ovSprite: Sprite | null = null;
  private ovDirty = false;
  private ovBox = [0, 0, 0, 0];
  private ovLast = 0;
  private unitTex: Record<string, Texture> = {};
  private unitSprites: Sprite[] = [];
  private bubbleSprites: Sprite[] = [];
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
    this.root.addChild(this.overviewLayer);
    this.root.addChild(this.chunkLayer);
    this.root.addChild(this.unitLayer);
    this.root.addChild(this.bubbleLayer);
    this.app.stage.addChild(this.root);
    const bank = getBank();
    bank.buildAtlas();
    const base = Texture.from(bank.atlas as HTMLCanvasElement);
    base.source.scaleMode = 'nearest';
    for (const key of Object.keys(bank.atlasRects)) {
      const r = bank.atlasRects[key];
      this.unitTex[key] = new Texture({ source: base.source, frame: new Rectangle(r.x, r.y, r.w, r.h) });
    }
    this.paintData = new ImageData(new Uint8ClampedArray(this.paintBuf.buffer), CHUNK_PX, CHUNK_PX);
    this.cursor = document.createElement('div');
    this.cursor.style.cssText = 'position:absolute;pointer-events:none;border:2px solid rgba(255,255,255,.85);border-radius:50%;display:none;box-sizing:border-box;transform:translate(-50%,-50%);z-index:2';
    host.appendChild(this.cursor);
    this.attachInput(this.app.canvas as HTMLCanvasElement);
    this.app.ticker.add(() => this.update());
  }

  setTiles(tiles: TileArrays, kmeta: Int8Array): void {
    this.tiles = tiles;
    this.kmeta = kmeta;
    this.kcol = kingdomColors(kmeta);
    this.chunksN = Math.ceil(tiles.size / CHUNK);
    const total = this.chunksN * this.chunksN;
    for (let i = 0; i < this.chunkSprite.length; i++) this.dropChunk(i);
    this.chunkCanvas = new Array(total).fill(null);
    this.chunkTex = new Array(total).fill(null);
    this.chunkSprite = new Array(total).fill(null);
    this.chunkDirty = new Uint8Array(total).fill(1);
    this.chunkSeen = new Float64Array(total);
    this.liveChunks = 0;
    this.buildOverview();
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.minZoom = Math.max(0.05, (Math.min(w, h) / (tiles.size * TILE)) * 0.95);
    this.zoom = this.minZoom;
    this.camX = (tiles.size * TILE) / 2;
    this.camY = (tiles.size * TILE) / 2;
  }

  private buildOverview(): void {
    const t = this.tiles as TileArrays;
    const S = t.size * OV;
    this.ovBuf = new Uint32Array(S * S);
    for (let y = 0; y < t.size; y++) for (let x = 0; x < t.size; x++) paintOverviewTile(this.ovBuf, S, t, x, y, this.kcol);
    if (this.ovSprite) {
      this.overviewLayer.removeChildren();
      this.ovSprite.destroy();
      if (this.ovTex) this.ovTex.destroy(true);
    }
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(this.ovBuf.buffer.slice(0)), S, S), 0, 0);
    this.ovCanvas = c;
    this.ovTex = Texture.from(c);
    this.ovTex.source.scaleMode = 'nearest';
    this.ovSprite = new Sprite(this.ovTex);
    this.ovSprite.scale.set(TILE / OV);
    this.overviewLayer.addChild(this.ovSprite);
    this.ovDirty = false;
  }

  private ovMark(tx: number, ty: number): void {
    const t = this.tiles as TileArrays;
    const S = t.size * OV;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        if (x < 0 || y < 0 || x >= t.size || y >= t.size) continue;
        paintOverviewTile(this.ovBuf, S, t, x, y, this.kcol);
      }
    }
    const x0 = Math.max(0, (tx - 1) * OV);
    const y0 = Math.max(0, (ty - 1) * OV);
    const x1 = Math.min(S, (tx + 2) * OV);
    const y1 = Math.min(S, (ty + 2) * OV);
    if (!this.ovDirty) this.ovBox = [x0, y0, x1, y1];
    else this.ovBox = [Math.min(this.ovBox[0], x0), Math.min(this.ovBox[1], y0), Math.max(this.ovBox[2], x1), Math.max(this.ovBox[3], y1)];
    this.ovDirty = true;
  }

  private flushOverview(now: number): void {
    if (!this.ovDirty || !this.ovCanvas || !this.ovTex || now - this.ovLast < 200) return;
    const t = this.tiles as TileArrays;
    const S = t.size * OV;
    const b = this.ovBox;
    const ctx = this.ovCanvas.getContext('2d') as CanvasRenderingContext2D;
    const img = new ImageData(new Uint8ClampedArray(this.ovBuf.buffer), S, S);
    ctx.putImageData(img, 0, 0, b[0], b[1], b[2] - b[0], b[3] - b[1]);
    this.ovTex.source.update();
    this.ovDirty = false;
    this.ovLast = now;
  }

  applyPatches(patches: Int32Array, kmeta: Int8Array): void {
    this.kmeta = kmeta;
    this.kcol = kingdomColors(kmeta);
    const t = this.tiles;
    if (!t) return;
    const n = t.size;
    for (let i = 0; i < patches.length; i += 6) {
      const idx = patches[i];
      t.type[idx] = patches[i + 1];
      t.res[idx] = patches[i + 2];
      t.bld[idx] = patches[i + 3];
      t.bvar[idx] = patches[i + 4];
      t.owner[idx] = patches[i + 5];
      const x = idx % n;
      const y = (idx - x) / n;
      this.markAround(x, y);
      this.ovMark(x, y);
    }
  }

  // Sprites overhang their tile (trees, walls, keeps), so a changed tile can dirty up to 2x2 chunks.
  private markAround(tx: number, ty: number): void {
    const cx0 = Math.floor((tx - 18) / CHUNK);
    const cx1 = Math.floor((tx + 3) / CHUNK);
    const cy0 = Math.floor((ty - 19) / CHUNK);
    const cy1 = Math.floor((ty + 1) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        if (cx < 0 || cy < 0 || cx >= this.chunksN || cy >= this.chunksN) continue;
        this.chunkDirty[cy * this.chunksN + cx] = 1;
      }
    }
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

  // Screen to tile coordinates, computed from the camera itself so it is always current.
  tileAt(sx: number, sy: number): number[] {
    const wx = this.camX + (sx - this.app.screen.width / 2) / this.zoom;
    const wy = this.camY + (sy - this.app.screen.height / 2) / this.zoom;
    return [wx / TILE, wy / TILE];
  }

  private dropChunk(i: number): void {
    const s = this.chunkSprite[i];
    if (s) {
      this.chunkLayer.removeChild(s);
      s.destroy();
    }
    const t = this.chunkTex[i];
    if (t) t.destroy(true);
    if (s || t) this.liveChunks--;
    this.chunkSprite[i] = null;
    this.chunkTex[i] = null;
    this.chunkCanvas[i] = null;
    if (this.chunkDirty.length > i) this.chunkDirty[i] = 1;
  }

  private chunkTexture(i: number): void {
    const t = this.tiles as TileArrays;
    const cx = i % this.chunksN;
    const cy = Math.floor(i / this.chunksN);
    paintChunk(this.paintBuf, t, cx, cy, this.kmeta);
    let canvas = this.chunkCanvas[i];
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = CHUNK_PX;
      canvas.height = CHUNK_PX;
      this.chunkCanvas[i] = canvas;
    }
    (canvas.getContext('2d') as CanvasRenderingContext2D).putImageData(this.paintData as ImageData, 0, 0);
    let tex = this.chunkTex[i];
    if (!tex) {
      tex = Texture.from(canvas);
      tex.source.scaleMode = 'nearest';
      this.chunkTex[i] = tex;
      const s = new Sprite(tex);
      s.position.set(cx * CHUNK_PX, cy * CHUNK_PX);
      this.chunkSprite[i] = s;
      this.chunkLayer.addChild(s);
      this.liveChunks++;
    } else {
      tex.source.update();
    }
    this.chunkDirty[i] = 0;
  }

  private evictChunks(visible: Set<number>): void {
    if (this.liveChunks <= MAX_LIVE_CHUNKS) return;
    const live: number[] = [];
    for (let i = 0; i < this.chunkSprite.length; i++) if (this.chunkSprite[i] && !visible.has(i)) live.push(i);
    live.sort((a, b) => this.chunkSeen[a] - this.chunkSeen[b]);
    for (const i of live) {
      if (this.liveChunks <= MAX_LIVE_CHUNKS - 10) break;
      this.dropChunk(i);
    }
  }

  private update(): void {
    if (!this.tiles) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const now = performance.now();
    this.zoom = Math.max(this.minZoom, Math.min(MAX_ZOOM, this.zoom));
    // After a gesture ends, ease to a whole number of device pixels per art pixel so pixels stay even.
    if (Object.keys(this.ptrs).length === 0 && now - this.lastGesture > 160 && this.zoom * this.app.renderer.resolution >= 1.5) {
      const res = this.app.renderer.resolution;
      const target = Math.max(this.minZoom, Math.min(MAX_ZOOM, Math.round(this.zoom * res) / res));
      if (Math.abs(target - this.zoom) > 0.002) this.zoom += (target - this.zoom) * 0.3;
    }
    const span = this.tiles.size * TILE;
    this.camX = Math.max(0, Math.min(span, this.camX));
    this.camY = Math.max(0, Math.min(span, this.camY));
    this.root.scale.set(this.zoom);
    this.root.position.set(w / 2 - this.camX * this.zoom, h / 2 - this.camY * this.zoom);

    const vx0 = this.camX - w / 2 / this.zoom;
    const vy0 = this.camY - h / 2 / this.zoom;
    const vx1 = this.camX + w / 2 / this.zoom;
    const vy1 = this.camY + h / 2 / this.zoom;
    const showChunks = this.zoom >= CHUNK_ZOOM;
    this.chunkLayer.visible = showChunks;
    if (showChunks) this.updateChunks(vx0, vy0, vx1, vy1, now);
    this.flushOverview(now);
    this.updateUnits(vx0, vy0, vx1, vy1);
  }

  private updateChunks(vx0: number, vy0: number, vx1: number, vy1: number, now: number): void {
    const c0x = Math.max(0, Math.floor(vx0 / CHUNK_PX));
    const c1x = Math.min(this.chunksN - 1, Math.floor(vx1 / CHUNK_PX));
    const c0y = Math.max(0, Math.floor(vy0 / CHUNK_PX));
    const c1y = Math.min(this.chunksN - 1, Math.floor(vy1 / CHUNK_PX));
    const mx = this.camX / CHUNK_PX;
    const my = this.camY / CHUNK_PX;
    const need: number[] = [];
    const visible = new Set<number>();
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        const i = cy * this.chunksN + cx;
        need.push(i);
        visible.add(i);
        this.chunkSeen[i] = now;
      }
    }
    need.sort((a, b) => {
      const da = Math.hypot((a % this.chunksN) + 0.5 - mx, Math.floor(a / this.chunksN) + 0.5 - my);
      const db = Math.hypot((b % this.chunksN) + 0.5 - mx, Math.floor(b / this.chunksN) + 0.5 - my);
      return da - db;
    });
    const t0 = performance.now();
    let painted = 0;
    for (const i of need) {
      if (!this.chunkDirty[i]) continue;
      if (painted > 0 && performance.now() - t0 > 8) break;
      this.chunkTexture(i);
      painted++;
    }
    for (let i = 0; i < this.chunkSprite.length; i++) {
      const s = this.chunkSprite[i];
      if (s) s.visible = visible.has(i);
    }
    this.evictChunks(visible);
  }

  private updateUnits(vx0: number, vy0: number, vx1: number, vy1: number): void {
    const f = this.frame;
    const now = performance.now();
    const t = Math.max(0, Math.min(1, (now - this.frameTime) / this.frameGap));
    let shown = 0;
    let bshown = 0;
    const showBubbles = this.zoom >= 1.6;
    if (f) {
      for (let k = 0; k < f.n; k++) {
        const id = f.id[k];
        const x = (this.prevX[id] + (this.curX[id] - this.prevX[id]) * t) * TILE;
        const y = (this.prevY[id] + (this.curY[id] - this.prevY[id]) * t) * TILE;
        if (x < vx0 - 20 || x > vx1 + 20 || y < vy0 - 20 || y > vy1 + 40) continue;
        let s = this.unitSprites[shown];
        if (!s) {
          s = new Sprite();
          s.anchor.set(0.5, 1);
          this.unitLayer.addChild(s);
          this.unitSprites[shown] = s;
        }
        const kind = f.kind[k];
        const kg = f.kingdom[k];
        const color = kind < 4 && kg >= 0 ? this.kmeta[kg * 2] % (UNIT_COLORS - 1) : UNIT_COLORS - 1;
        const flags = f.flags[k];
        const frame = flags & 2 ? (Math.floor(now / 140) + id) & 1 : 0;
        s.texture = this.unitTex['u' + kind + '_' + color + '_' + frame];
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
          b.texture = this.unitTex['bub' + bub];
          b.visible = true;
          b.position.set(x, y - 9);
          bshown++;
        }
      }
    }
    for (let i = shown; i < this.unitSprites.length; i++) this.unitSprites[i].visible = false;
    for (let i = bshown; i < this.bubbleSprites.length; i++) this.bubbleSprites[i].visible = false;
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

    // One combined step keeps the map point that was under the old pinch midpoint under the new midpoint.
    const gestureStep = (mid: Ptr, dist: number): void => {
      const before = [this.camX + (this.lastMid.x - sw() / 2) / this.zoom, this.camY + (this.lastMid.y - sh() / 2) / this.zoom];
      if (this.lastDist > 0 && dist > 0) this.zoom = Math.max(this.minZoom, Math.min(MAX_ZOOM, this.zoom * (dist / this.lastDist)));
      this.camX = before[0] - (mid.x - sw() / 2) / this.zoom;
      this.camY = before[1] - (mid.y - sh() / 2) / this.zoom;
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
