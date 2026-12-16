import { Container, Sprite, Texture } from 'pixi.js';
import type { Application } from 'pixi.js';
import { TILE, KINGDOM_COLORS, BUB } from '../shared/constants';
import { FX, FX_STRIDE } from '../shared/fx';
import type { UnitFrame } from '../shared/protocol';
import type { GameRenderer } from './GameRenderer';

// The look of a fight: slashes and sparks where soldiers and animals are fighting, blood, dust and souls where someone dies, bodies that stay for a while,
// arrows that fly from towers, and dust, debris, smoke and embers where a building collapses. It lives in its own layer of the map, so it moves and zooms with it,
// and it is only drawn once you are zoomed in. Nothing here touches the simulation: it only draws what the frames tell it.
const MAX_PARTICLES = 480;
const MAX_SLASHES = 60;
const MAX_BODIES = 70;
const BODY_LIFE = 9;
const BODY_FADE = 2;
const MAX_EVENTS_PER_FRAME = 40;
const MIN_ZOOM = 0.5;
const SLASH_MS = 360;

const BLOOD = [0xb3262e, 0x8e1c24, 0xd23a3a];
const SPARK = [0xffffff, 0xfff1a8, 0xffc247];
const DEBRIS = [0x5a3a22, 0x7a7a86, 0x3e3226, 0x9a8a70];

interface Particle {
  sprite: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  alpha: number;
  sparks: boolean;
}

interface Body {
  sprite: Sprite;
  age: number;
}

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function pickOf(list: number[]): number {
  return list[Math.floor(Math.random() * list.length)];
}

// a crescent of the swing, one picture for each part of it
function slashTexture(frame: number): Texture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const start = -2.0 + frame * 0.85;
  for (let a = start; a < start + 1.4; a += 0.11) {
    const x = Math.round(8 + Math.cos(a) * 6);
    const y = Math.round(8 + Math.sin(a) * 6);
    g.fillStyle = '#ffe9a0';
    g.fillRect(x, y, 2, 2);
    g.fillStyle = '#ffffff';
    g.fillRect(x, y, 1, 1);
  }
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

// a fallen person lying down, with the kingdom's colour on the tunic
function bodyTexture(color: number): Texture {
  const c = document.createElement('canvas');
  c.width = 12;
  c.height = 6;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#2a1f2d';
  g.fillRect(0, 1, 12, 4);
  g.fillStyle = KINGDOM_COLORS[color % KINGDOM_COLORS.length];
  g.fillRect(3, 1, 6, 3);
  g.fillStyle = '#f0c7a0';
  g.fillRect(1, 1, 2, 3);
  g.fillStyle = '#4a3a3a';
  g.fillRect(9, 2, 2, 2);
  g.fillStyle = '#b3262e';
  g.fillRect(5, 4, 2, 1);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

export class CombatFx {
  private layer = new Container();
  private root: Container | null = null;
  private app: Application | null = null;
  private particles: Particle[] = [];
  private spare: Sprite[] = [];
  private slashFrames: Texture[] = [];
  private slashSprites: Sprite[] = [];
  private bodyTex = new Map<number, Texture>();
  private bodies: Body[] = [];
  private fightIds: number[] = [];
  private fightX: number[] = [];
  private fightY: number[] = [];
  private fightFace: number[] = [];
  private lastCycle = new Map<number, number>();
  private on = false;
  private dead = false;

  constructor(r: GameRenderer) {
    // the renderer keeps its map layers and its application to itself; this layer joins them, just under the work bubbles
    const inner = r as unknown as { root?: Container; app?: Application };
    if (!inner.root || !inner.app) return;
    this.root = inner.root;
    this.app = inner.app;
    for (let f = 0; f < 3; f++) this.slashFrames.push(slashTexture(f));
    const at = Math.max(0, this.root.children.length - 1);
    this.root.addChildAt(this.layer, at);
    this.app.ticker.add(this.tick, this);
    this.on = true;
  }

  // what the simulation reported since the last frame: deaths, arrows and collapsing buildings
  addEvents(a: Float32Array): void {
    if (!this.on || !this.layer.visible) return;
    const n = Math.min(Math.floor(a.length / FX_STRIDE), MAX_EVENTS_PER_FRAME);
    for (let e = 0; e < n; e++) {
      const o = e * FX_STRIDE;
      const kind = a[o];
      const x = a[o + 1] * TILE;
      const y = a[o + 2] * TILE;
      if (kind === FX.DEATH) this.death(x, y, a[o + 3] | 0, a[o + 4] | 0);
      else if (kind === FX.ARROW) this.arrow(x, y, a[o + 3] * TILE, a[o + 4] * TILE);
      else if (kind === FX.COLLAPSE) this.collapse(x, y);
    }
  }

  // the units of the latest frame: everyone fighting gets a slash and sparks
  setUnits(f: UnitFrame): void {
    if (!this.on) return;
    this.fightIds.length = 0;
    this.fightX.length = 0;
    this.fightY.length = 0;
    this.fightFace.length = 0;
    for (let k = 0; k < f.n && this.fightIds.length < MAX_SLASHES; k++) {
      if (f.bubble[k] !== BUB.FIGHT) continue;
      this.fightIds.push(f.id[k]);
      this.fightX.push(f.x[k] * TILE);
      this.fightY.push(f.y[k] * TILE);
      this.fightFace.push(f.flags[k] & 1);
    }
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    if (this.app) this.app.ticker.remove(this.tick, this);
    if (this.root) this.root.removeChild(this.layer);
    this.layer.destroy({ children: true });
    for (const t of this.slashFrames) t.destroy(true);
    this.bodyTex.forEach((t) => t.destroy(true));
    this.on = false;
  }

  // ---- making things ----

  private emit(x: number, y: number, vx: number, vy: number, life: number, size: number, color: number, gravity: number, grow: number, alpha: number, sparks: boolean): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    let s = this.spare.pop();
    if (!s) {
      s = new Sprite(Texture.WHITE);
      s.anchor.set(0.5);
      this.layer.addChild(s);
    }
    s.visible = true;
    s.tint = color;
    s.rotation = 0;
    this.particles.push({ sprite: s, x, y, vx, vy, gravity, life, max: life, size, grow, alpha, sparks });
  }

  private burst(x: number, y: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = rnd(0, Math.PI * 2);
      const v = rnd(speed * 0.4, speed);
      this.emit(x, y, Math.cos(a) * v, Math.sin(a) * v - 10, rnd(0.18, 0.4), 1.5, pickOf(SPARK), 90, 0, 1, false);
    }
  }

  private death(x: number, y: number, color: number, flags: number): void {
    const violent = (flags & 1) !== 0;
    const animal = (flags & 2) !== 0;
    if (violent) {
      for (let i = 0; i < (animal ? 5 : 9); i++) this.emit(x, y - 6, rnd(-30, 30), rnd(-55, -8), 0.45, 1.5, pickOf(BLOOD), 150, 0, 1, false);
      for (let i = 0; i < 4; i++) this.emit(x + rnd(-3, 3), y - 3, rnd(-8, 8), rnd(-8, 0), 0.7, 3, 0xcfc8c0, 0, 3, 0.6, false);
      if (!animal) this.addBody(x, y, color);
    } else {
      // a quiet death: a few pale wisps rising
      for (let i = 0; i < 5; i++) this.emit(x + rnd(-3, 3), y - 6, rnd(-4, 4), rnd(-18, -8), 1.1, 2, 0xffffff, 0, 1.5, 0.8, false);
    }
  }

  private addBody(x: number, y: number, color: number): void {
    if (this.bodies.length >= MAX_BODIES) {
      const old = this.bodies.shift() as Body;
      this.layer.removeChild(old.sprite);
      old.sprite.destroy();
    }
    const key = color % KINGDOM_COLORS.length;
    let tex = this.bodyTex.get(key);
    if (!tex) {
      tex = bodyTexture(key);
      this.bodyTex.set(key, tex);
    }
    const s = new Sprite(tex);
    s.anchor.set(0.5, 0.5);
    s.position.set(x, y - 1);
    // bodies lie under the particles but over the ground
    this.layer.addChildAt(s, 0);
    this.bodies.push({ sprite: s, age: 0 });
  }

  private arrow(x: number, y: number, tx: number, ty: number): void {
    const sx = x;
    const sy = y - 14;
    const flight = 0.25;
    const vx = (tx - sx) / flight;
    const vy = (ty - 6 - sy) / flight;
    this.emit(sx, sy, vx, vy, flight, 2, 0x4a3320, 0, 0, 1, true);
    this.emit(sx - vx * 0.06, sy - vy * 0.06, vx, vy, flight, 1.5, 0x9a7a4a, 0, 0, 0.8, false);
  }

  private collapse(x: number, y: number): void {
    for (let i = 0; i < 14; i++) this.emit(x + rnd(-10, 10), y + rnd(-6, 6), rnd(-12, 12), rnd(-10, -2), rnd(0.7, 1.4), 4, 0xb9aa94, 0, 5, 0.75, false);
    for (let i = 0; i < 10; i++) this.emit(x + rnd(-4, 4), y - 4, rnd(-40, 40), rnd(-70, -20), 0.6, 2, pickOf(DEBRIS), 200, 0, 1, false);
    for (let i = 0; i < 8; i++) this.emit(x + rnd(-6, 6), y - 6, rnd(-4, 4), rnd(-14, -6), rnd(1.8, 2.8), 4, 0x4a4650, 0, 6, 0.6, false);
    for (let i = 0; i < 6; i++) this.emit(x + rnd(-4, 4), y - 6, rnd(-18, 18), rnd(-45, -15), 0.8, 1.5, 0xffa030, 40, 0, 1, false);
  }

  // ---- the passing of time ----

  private tick(): void {
    if (!this.on || !this.root || !this.app) return;
    const zoom = this.root.scale.x;
    this.layer.visible = zoom >= MIN_ZOOM;
    if (!this.layer.visible) return;
    const dt = Math.min(0.1, this.app.ticker.deltaMS / 1000);
    this.updateParticles(dt);
    this.updateBodies(dt);
    this.updateSlashes(performance.now());
  }

  private updateParticles(dt: number): void {
    let keep = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (p.sparks) this.burst(p.x, p.y, 5, 50);
        p.sprite.visible = false;
        this.spare.push(p.sprite);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      const t = p.life / p.max;
      const size = p.size + p.grow * (1 - t);
      p.sprite.position.set(Math.round(p.x), Math.round(p.y));
      p.sprite.width = size;
      p.sprite.height = size;
      p.sprite.alpha = p.alpha * Math.min(1, t * 2.2);
      this.particles[keep++] = p;
    }
    this.particles.length = keep;
  }

  private updateBodies(dt: number): void {
    let keep = 0;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      b.age += dt;
      if (b.age >= BODY_LIFE) {
        this.layer.removeChild(b.sprite);
        b.sprite.destroy();
        continue;
      }
      b.sprite.alpha = b.age > BODY_LIFE - BODY_FADE ? (BODY_LIFE - b.age) / BODY_FADE : 1;
      this.bodies[keep++] = b;
    }
    this.bodies.length = keep;
  }

  // each fighter swings every SLASH_MS, a little out of step with the others, and sparks fly where the swing lands
  private updateSlashes(now: number): void {
    const n = this.fightIds.length;
    for (let j = 0; j < n; j++) {
      let s = this.slashSprites[j];
      if (!s) {
        s = new Sprite(this.slashFrames[0]);
        s.anchor.set(0.5);
        this.layer.addChild(s);
        this.slashSprites[j] = s;
      }
      const id = this.fightIds[j];
      const phase = now + id * 137;
      const cycle = Math.floor(phase / SLASH_MS);
      const frame = Math.floor((phase % SLASH_MS) / (SLASH_MS / 3));
      const dir = this.fightFace[j] === 1 ? -1 : 1;
      s.visible = true;
      s.texture = this.slashFrames[Math.min(2, frame)];
      s.scale.x = dir;
      s.position.set(Math.round(this.fightX[j] + dir * 7), Math.round(this.fightY[j] - 6));
      if (this.lastCycle.get(id) !== cycle) {
        this.lastCycle.set(id, cycle);
        this.burst(this.fightX[j] + dir * 9, this.fightY[j] - 6, 4, 38);
      }
    }
    for (let j = n; j < this.slashSprites.length; j++) this.slashSprites[j].visible = false;
    if (this.lastCycle.size > 600) this.lastCycle.clear();
  }
}
