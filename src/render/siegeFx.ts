import { Container, Sprite, Texture } from 'pixi.js';
import { TILE, KINGDOM_COLORS } from '../shared/constants';
import type { GameRenderer } from './GameRenderer';

// The siege engines on the map: a battering ram on wheels with a roof, and a catapult. They are drawn in a layer of their own that moves and zooms with the map (see GameRenderer.addEffects),
// glide between the frames of the simulation, carry the colour of their kingdom, and show a health bar once they are hurt.
// A ram pulls its log back while it works and drives it forward at each blow; a catapult stands loaded, swings its arm at each throw and sends a stone flying to what it aims at.
// The blows themselves (sparks, flames, and the collapse of the building) come from the simulation like any other (see CombatFx).
const STRIDE = 9;
const MIN_ZOOM = 0.5;
// how long the arm of a catapult stays swung, and the log of a ram stays driven forward, after a blow
const SWING_MS = 420;
// how long a thrown stone flies, in seconds, and how high it arcs, in pixels
const FLIGHT_S = 0.6;
const ARC = 16;
const BAR_W = 20;

interface Entry {
  box: Container;
  body: Sprite;
  back: Sprite;
  fill: Sprite;
  kind: number;
  color: number;
  flags: number;
  hp: number;
  px: number;
  py: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  strikeAt: number;
  seen: boolean;
}

interface Shot {
  sprite: Sprite;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  age: number;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  draw(g);
  outline(g, w, h);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

// a dark one-pixel outline round everything that is drawn, as every sprite of the game has
function outline(g: CanvasRenderingContext2D, w: number, h: number): void {
  const data = g.getImageData(0, 0, w, h);
  const a = data.data;
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 0;
  const edge: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) edge.push(y * w + x);
    }
  }
  g.fillStyle = '#2a1f2d';
  for (const i of edge) g.fillRect(i % w, Math.floor(i / w), 1, 1);
}

function wheel(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  g.fillStyle = '#3e2a18';
  g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.fillStyle = '#8a5a30';
  g.fillRect(cx - 1, cy - 1, 2, 2);
  g.fillStyle = '#5a3b24';
  g.fillRect(cx - r, cy - r, r * 2, 1);
}

function shadow(g: CanvasRenderingContext2D, w: number, y: number): void {
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(2, y, w - 4, 2);
  g.fillRect(4, y + 2, w - 8, 1);
}

// pose 0 the log driven forward, pose 1 pulled back
function ramTexture(color: string, pose: number): Texture {
  return canvasTexture(32, 18, (g) => {
    shadow(g, 30, 15);
    wheel(g, 7, 13, 2);
    wheel(g, 20, 13, 2);
    g.fillStyle = '#5a3b24';
    g.fillRect(3, 10, 21, 2);
    g.fillStyle = '#8a5a30';
    g.fillRect(3, 3, 19, 6);
    g.fillRect(6, 2, 13, 1);
    g.fillStyle = '#b07a42';
    g.fillRect(8, 1, 9, 1);
    g.fillRect(6, 2, 13, 1);
    g.fillRect(3, 3, 19, 1);
    g.fillStyle = '#6b4423';
    g.fillRect(3, 8, 19, 1);
    g.fillRect(3, 5, 19, 1);
    g.fillStyle = color;
    g.fillRect(10, 4, 6, 3);
    g.fillStyle = '#5a3b24';
    g.fillRect(3, 9, 2, 2);
    g.fillRect(20, 9, 2, 2);
    const sh = pose === 0 ? 4 : 0;
    g.fillStyle = '#a8793f';
    g.fillRect(5 + sh, 8, 19, 2);
    g.fillStyle = '#c79a5a';
    g.fillRect(5 + sh, 8, 19, 1);
    g.fillStyle = '#aeb4c8';
    g.fillRect(24 + sh, 7, 3, 4);
    g.fillStyle = '#dfe6f2';
    g.fillRect(24 + sh, 7, 3, 1);
  });
}

// pose 0 the arm drawn back and loaded, pose 1 the arm swung forward and empty
function catapultTexture(color: string, pose: number): Texture {
  return canvasTexture(30, 24, (g) => {
    shadow(g, 28, 21);
    wheel(g, 7, 19, 3);
    wheel(g, 22, 19, 3);
    g.fillStyle = '#6b4a2e';
    g.fillRect(3, 15, 24, 3);
    g.fillStyle = '#8a5a30';
    g.fillRect(3, 15, 24, 1);
    g.fillRect(7, 10, 3, 6);
    g.fillRect(20, 10, 3, 6);
    g.fillStyle = '#a8793f';
    g.fillRect(7, 10, 16, 2);
    g.fillStyle = color;
    g.fillRect(4, 6, 4, 3);
    const loaded = pose === 0;
    g.fillStyle = '#c79a5a';
    for (let k = 0; k <= 8; k++) {
      const x = loaded ? 15 - k : 14 + k;
      g.fillRect(x, 11 - k, 2, 2);
    }
    g.fillStyle = '#5a3b24';
    if (loaded) {
      g.fillRect(3, 2, 5, 3);
      g.fillStyle = '#8e8a9c';
      g.fillRect(4, 0, 4, 3);
      g.fillStyle = '#b4b1c0';
      g.fillRect(4, 0, 2, 1);
    } else {
      g.fillRect(21, 2, 5, 3);
    }
  });
}

function stoneTexture(): Texture {
  return canvasTexture(6, 6, (g) => {
    g.fillStyle = '#8e8a9c';
    g.fillRect(1, 1, 4, 4);
    g.fillStyle = '#b4b1c0';
    g.fillRect(1, 1, 2, 1);
  });
}

export class SiegeFx {
  private layer = new Container();
  private host: GameRenderer;
  private tickFn = (): void => this.tick();
  private entries = new Map<number, Entry>();
  private shots: Shot[] = [];
  private shotSprites: Sprite[] = [];
  private tex = new Map<number, Texture>();
  private stone: Texture;
  private colors: number[] = [];
  private frameTime = 0;
  private frameGap = 60;
  private dead = false;

  constructor(r: GameRenderer) {
    this.host = r;
    this.stone = stoneTexture();
    r.addEffects(this.layer);
    r.onFrame(this.tickFn);
  }

  private texture(kind: number, color: number, pose: number): Texture {
    const key = (kind * 9 + color) * 2 + pose;
    let t = this.tex.get(key);
    if (!t) {
      const hex = color >= KINGDOM_COLORS.length ? '#a58b6b' : KINGDOM_COLORS[color];
      t = kind === 0 ? ramTexture(hex, pose) : catapultTexture(hex, pose);
      this.tex.set(key, t);
    }
    return t;
  }

  // the engines of the latest frame (STRIDE numbers each, see siege.ts) and the colour of every kingdom
  setEngines(a: Float32Array | undefined, kmeta: Int8Array): void {
    if (this.dead) return;
    const now = performance.now();
    this.frameGap = Math.max(30, Math.min(200, now - this.frameTime));
    this.frameTime = now;
    this.colors.length = 0;
    for (let i = 0; i + 1 < kmeta.length; i += 2) this.colors.push(kmeta[i]);
    this.entries.forEach((e) => {
      e.seen = false;
    });
    const n = a ? Math.floor(a.length / STRIDE) : 0;
    for (let k = 0; k < n; k++) {
      const o = k * STRIDE;
      const id = a![o];
      const kind = a![o + 3];
      const kg = a![o + 4];
      const flags = a![o + 5];
      let e = this.entries.get(id);
      if (!e) {
        const box = new Container();
        const body = new Sprite();
        body.anchor.set(0.5, 1);
        const back = new Sprite(Texture.WHITE);
        back.anchor.set(0.5);
        back.tint = 0x2a1f2d;
        back.width = BAR_W + 2;
        back.height = 4;
        const fill = new Sprite(Texture.WHITE);
        fill.anchor.set(0, 0.5);
        fill.tint = 0x4f8a2f;
        fill.height = 2;
        box.addChild(body);
        box.addChild(back);
        box.addChild(fill);
        this.layer.addChild(box);
        e = { box, body, back, fill, kind, color: 8, flags: 0, hp: 1, px: a![o + 1], py: a![o + 2], cx: a![o + 1], cy: a![o + 2], tx: 0, ty: 0, strikeAt: -1e9, seen: true };
        this.entries.set(id, e);
      } else {
        e.px = e.cx;
        e.py = e.cy;
      }
      e.cx = a![o + 1];
      e.cy = a![o + 2];
      e.kind = kind;
      e.color = kg >= 0 && kg < this.colors.length ? this.colors[kg] & 255 : 8;
      e.hp = a![o + 6];
      e.tx = a![o + 7];
      e.ty = a![o + 8];
      // a blow or a throw has just begun
      if ((flags & 4) !== 0 && (e.flags & 4) === 0) {
        e.strikeAt = now;
        if (kind === 1) this.shots.push({ sprite: this.shotSprite(), sx: e.cx * TILE, sy: e.cy * TILE - 14, tx: e.tx * TILE, ty: e.ty * TILE - 4, age: 0 });
      }
      e.flags = flags;
      e.seen = true;
    }
    this.entries.forEach((e, id) => {
      if (e.seen) return;
      this.layer.removeChild(e.box);
      e.box.destroy({ children: true });
      this.entries.delete(id);
    });
  }

  private shotSprite(): Sprite {
    const s = new Sprite(this.stone);
    s.anchor.set(0.5);
    this.layer.addChild(s);
    this.shotSprites.push(s);
    return s;
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.host.offFrame(this.tickFn);
    this.host.removeEffects(this.layer);
    this.layer.destroy({ children: true });
    this.tex.forEach((t) => t.destroy(true));
    this.stone.destroy(true);
  }

  private tick(): void {
    if (this.dead) return;
    const zoom = this.host.getZoom();
    this.layer.visible = zoom >= MIN_ZOOM;
    if (!this.layer.visible) return;
    const now = performance.now();
    const dt = Math.min(0.1, this.host.frameMs() / 1000);
    const t = Math.min(1, Math.max(0, (now - this.frameTime) / this.frameGap));
    this.entries.forEach((e) => {
      const x = (e.px + (e.cx - e.px) * t) * TILE;
      const y = (e.py + (e.cy - e.py) * t) * TILE;
      const moving = Math.abs(e.cx - e.px) + Math.abs(e.cy - e.py) > 0.001;
      const struck = now - e.strikeAt < SWING_MS;
      // a ram drives its log forward at a blow and pulls it back while it works; a catapult swings its arm at a throw
      const pose = e.kind === 0 ? (struck || !(e.flags & 2) ? 0 : 1) : struck ? 1 : 0;
      e.body.texture = this.texture(e.kind, e.color, pose);
      e.body.scale.x = e.flags & 1 ? -1 : 1;
      const bump = moving ? (Math.floor(now / 140) & 1) : 0;
      e.box.position.set(Math.round(x), Math.round(y) + 2 - bump);
      const hurt = e.hp < 0.999;
      e.back.visible = hurt;
      e.fill.visible = hurt;
      if (hurt) {
        e.back.position.set(0, -26);
        e.fill.position.set(-BAR_W / 2, -26);
        e.fill.width = Math.max(1, Math.round(BAR_W * e.hp));
      }
    });
    // the stones in flight, on an arc
    let keep = 0;
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      s.age += dt;
      const u = s.age / FLIGHT_S;
      if (u >= 1) {
        this.layer.removeChild(s.sprite);
        s.sprite.destroy();
        const at = this.shotSprites.indexOf(s.sprite);
        if (at >= 0) this.shotSprites.splice(at, 1);
        continue;
      }
      s.sprite.position.set(Math.round(s.sx + (s.tx - s.sx) * u), Math.round(s.sy + (s.ty - s.sy) * u - Math.sin(Math.PI * u) * ARC));
      this.shots[keep++] = s;
    }
    this.shots.length = keep;
  }
}
