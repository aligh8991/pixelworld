import { Application, Container, Sprite, Texture, Rectangle } from 'pixi.js';
import { TILE, CHUNK, MAX_UNITS } from '../shared/constants';
import type { TileArrays, UnitFrame } from '../shared/protocol';
import { getBank, UNIT_COLORS } from './sprites';
import { paintChunk } from './chunkPainter';
import { UNIT_W, UNIT_H, BUBBLE_W, BUBBLE_H } from './spriteData';

export interface RendererCallbacks {
  onTap: (tx: number, ty: number) => void;
  onStroke: (tx: number, ty: number, first: boolean) => void;
  onStrokeEnd: () => void;
}

interface Ptr {
  x: number;
  y: number;
}

export class GameRenderer {
  private app = new Application();
  private host: HTMLElement | null = null;
  private root = new Container();
  private chunkLayer = new Container();
  private unitLayer = new Container();
  private bubbleLayer = new Container();
  private tiles: TileArrays | null = null;
  private kmeta = new Int8Array(0);
  private chunksN = 0;
  private chunkCanvas: (HTMLCanvasElement | null)[] = [];
  private chunkTex: (Texture | null)[] = [];
  private chunkSprite: (Sprite | null)[] = [];
  private chunkDirty: Uint8Array = new Uint8Array(0);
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
  private zoom = 2;
  private minZoom = 0.5;
  private ptrs: Record<number, Ptr> = {};
  private downPos: Ptr | null = null;
  private downTime = 0;
  private moved = false;
  private strokeOn = false;
  private lastStroke = 0;
  private lastTile = -1;
  private pinchDist = 0;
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
      background: '#2a5c9c',
      antialias: false,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, maxResolution),
    });
    if (this.destroyed) return;
    host.appendChild(this.app.canvas);
    this.app.canvas.style.touchAction = 'none';
    this.app.canvas.style.imageRendering = 'pixelated';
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
    this.cursor = document.createElement('div');
    this.cursor.style.cssText = 'position:absolute;pointer-events:none;border:2px solid rgba(255,255,255,.85);border-radius:50%;display:none;box-sizing:border-box;transform:translate(-50%,-50%);z-index:2';
    host.appendChild(this.cursor);
    this.attachInput(this.app.canvas as HTMLCanvasElement);
    this.app.ticker.add(() => this.update());
  }

  setTiles(tiles: TileArrays, kmeta: Int8Array): void {
    this.tiles = tiles;
    this.kmeta = kmeta;
    this.chunksN = Math.ceil(tiles.size / CHUNK);
    const total = this.chunksN * this.chunksN;
    this.chunkCanvas = new Array(total).fill(null);
    this.chunkTex = new Array(total).fill(null);
    this.chunkSprite = new Array(total).fill(null);
    this.chunkDirty = new Uint8Array(total).fill(1);
    this.chunkLayer.removeChildren();
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.minZoom = Math.max(0.3, Math.min(w, h) / (tiles.size * TILE) * 0.9);
    this.zoom = Math.max(this.minZoom, 2);
    this.camX = (tiles.size * TILE) / 2;
    this.camY = (tiles.size * TILE) / 2;
  }

  applyPatches(patches: Int32Array, kmeta: Int8Array): void {
    this.kmeta = kmeta;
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
      const cx = Math.floor(x / CHUNK);
      const cy = Math.floor(y / CHUNK);
      this.markChunk(cx, cy);
      const lx = x % CHUNK;
      const ly = y % CHUNK;
      if (lx === 0) this.markChunk(cx - 1, cy);
      if (lx === CHUNK - 1) this.markChunk(cx + 1, cy);
      if (ly === 0) this.markChunk(cx, cy - 1);
      if (ly === CHUNK - 1) this.markChunk(cx, cy + 1);
    }
  }

  private markChunk(cx: number, cy: number): void {
    if (cx < 0 || cy < 0 || cx >= this.chunksN || cy >= this.chunksN) return;
    this.chunkDirty[cy * this.chunksN + cx] = 1;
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
    if (zoom) this.zoom = Math.max(this.minZoom, Math.min(8, zoom));
  }

  setBrush(radius: number): void {
    this.brushRadius = radius;
  }

  tileAt(sx: number, sy: number): number[] {
    const wx = (sx - this.root.x) / this.zoom;
    const wy = (sy - this.root.y) / this.zoom;
    return [wx / TILE, wy / TILE];
  }

  private chunkTexture(i: number): void {
    const t = this.tiles as TileArrays;
    const cx = i % this.chunksN;
    const cy = Math.floor(i / this.chunksN);
    let canvas = this.chunkCanvas[i];
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = CHUNK * TILE;
      canvas.height = CHUNK * TILE;
      this.chunkCanvas[i] = canvas;
    }
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.imageSmoothingEnabled = false;
    paintChunk(ctx, t, cx, cy, this.kmeta);
    let tex = this.chunkTex[i];
    if (!tex) {
      tex = Texture.from(canvas);
      tex.source.scaleMode = 'nearest';
      this.chunkTex[i] = tex;
      const s = new Sprite(tex);
      s.position.set(cx * CHUNK * TILE, cy * CHUNK * TILE);
      this.chunkSprite[i] = s;
      this.chunkLayer.addChild(s);
    } else {
      tex.source.update();
    }
    this.chunkDirty[i] = 0;
  }

  private update(): void {
    if (!this.tiles) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.zoom = Math.max(this.minZoom, Math.min(8, this.zoom));
    const span = this.tiles.size * TILE;
    this.camX = Math.max(0, Math.min(span, this.camX));
    this.camY = Math.max(0, Math.min(span, this.camY));
    this.root.scale.set(this.zoom);
    this.root.position.set(w / 2 - this.camX * this.zoom, h / 2 - this.camY * this.zoom);

    const vx0 = this.camX - w / 2 / this.zoom;
    const vy0 = this.camY - h / 2 / this.zoom;
    const vx1 = this.camX + w / 2 / this.zoom;
    const vy1 = this.camY + h / 2 / this.zoom;
    const cs = CHUNK * TILE;
    const c0x = Math.max(0, Math.floor(vx0 / cs));
    const c1x = Math.min(this.chunksN - 1, Math.floor(vx1 / cs));
    const c0y = Math.max(0, Math.floor(vy0 / cs));
    const c1y = Math.min(this.chunksN - 1, Math.floor(vy1 / cs));
    let budget = 5;
    const need: number[] = [];
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) need.push(cy * this.chunksN + cx);
    const mx = this.camX / cs;
    const my = this.camY / cs;
    need.sort((a, b) => {
      const da = Math.hypot((a % this.chunksN) + 0.5 - mx, Math.floor(a / this.chunksN) + 0.5 - my);
      const db = Math.hypot((b % this.chunksN) + 0.5 - mx, Math.floor(b / this.chunksN) + 0.5 - my);
      return da - db;
    });
    for (const i of need) {
      if (this.chunkDirty[i] && budget > 0) {
        this.chunkTexture(i);
        budget--;
      }
    }
    for (let i = 0; i < this.chunkSprite.length; i++) {
      const s = this.chunkSprite[i];
      if (!s) continue;
      const cx = i % this.chunksN;
      const cy = Math.floor(i / this.chunksN);
      s.visible = cx >= c0x && cx <= c1x && cy >= c0y && cy <= c1y;
    }
    this.updateUnits(vx0, vy0, vx1, vy1);
  }

  private updateUnits(vx0: number, vy0: number, vx1: number, vy1: number): void {
    const f = this.frame;
    const now = performance.now();
    const t = Math.max(0, Math.min(1, (now - this.frameTime) / this.frameGap));
    let shown = 0;
    let bshown = 0;
    const showBubbles = this.zoom >= 2.2;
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
    const pos = (e: PointerEvent): Ptr => {
      const r = rect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const count = (): number => Object.keys(this.ptrs).length;
    const zoomAt = (sx: number, sy: number, factor: number): void => {
      const before = this.tileAt(sx, sy);
      this.zoom = Math.max(this.minZoom, Math.min(8, this.zoom * factor));
      this.root.scale.set(this.zoom);
      this.camX = before[0] * TILE - (sx - this.app.screen.width / 2) / this.zoom;
      this.camY = before[1] * TILE - (sy - this.app.screen.height / 2) / this.zoom;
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
      if (count() === 1) {
        this.downPos = p;
        this.downTime = performance.now();
        this.moved = false;
        this.strokeOn = false;
        this.lastTile = -1;
      } else if (count() === 2) {
        const k = Object.keys(this.ptrs);
        const a = this.ptrs[Number(k[0])];
        const b = this.ptrs[Number(k[1])];
        this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        this.strokeOn = false;
        this.moved = true;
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
        const k = Object.keys(this.ptrs);
        const a = this.ptrs[Number(k[0])];
        const b = this.ptrs[Number(k[1])];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        if (this.pinchDist > 0) zoomAt(mx, my, d / this.pinchDist);
        this.pinchDist = d;
        if (e.pointerId === Number(k[0])) {
          this.camX -= (p.x - prev.x) / 2 / this.zoom;
          this.camY -= (p.y - prev.y) / 2 / this.zoom;
        } else {
          this.camX -= (p.x - prev.x) / 2 / this.zoom;
          this.camY -= (p.y - prev.y) / 2 / this.zoom;
        }
        return;
      }
      const dp = this.downPos as Ptr;
      if (!this.moved && Math.hypot(p.x - dp.x, p.y - dp.y) > 6) this.moved = true;
      const wantPan = this.mode === 'pan' || e.buttons === 2 || e.buttons === 4;
      if (wantPan) {
        if (this.moved) {
          this.camX -= (p.x - prev.x) / this.zoom;
          this.camY -= (p.y - prev.y) / this.zoom;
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
      if (wasSingle && !this.moved && performance.now() - this.downTime < 600 && e.type === 'pointerup') {
        const t = this.tileAt(p.x, p.y);
        if (this.mode === 'pan') this.cb.onTap(t[0], t[1]);
        else this.cb.onStroke(t[0], t[1], true);
      }
      if (this.strokeOn) this.cb.onStrokeEnd();
      this.strokeOn = false;
      if (count() === 0) this.pinchDist = 0;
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
        const p = pos(e as unknown as PointerEvent);
        zoomAt(p.x, p.y, e.deltaY < 0 ? 1.15 : 1 / 1.15);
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

export { UNIT_W, UNIT_H, BUBBLE_W, BUBBLE_H };
