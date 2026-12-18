import { Container, Sprite, Texture } from 'pixi.js';
import { TILE, KINGDOM_COLORS, BUB, MAX_UNITS } from '../shared/constants';
import { FX, FX_STRIDE } from '../shared/fx';
import { ROLE } from '../shared/look';
import type { Stats, UnitFrame } from '../shared/protocol';
import type { GameRenderer } from './GameRenderer';
import { SWORD, CLAW, FIST, SWING_MS, swingKindOf, swingPhase } from './swing';
import { markDeath } from './deathMarks';
import { windTuning } from './windTuning';

// The life on top of the map, drawn in a layer of its own that moves and zooms with the map (it joins the map through GameRenderer.addEffects).
// Nothing here touches the simulation: it only draws what the frames tell it.
// - Fights: a swing for everyone who is fighting, different for swords (a crescent), claws (three scratches) and fists (a small burst), with an impact flash and sparks, blood or dust.
//   The units swing their arms by the same clock (see swing.ts), so the flash lands as the arm comes down. Now and then (one blow in five, out of step for everyone) a blow is a heavy one:
//   a bigger flash and more sparks, blood or dust.
// - Deaths: blood and dust for a violent death, with a splash of blood on the ground and, for a person, a body, both of which stay for a while; pale wisps for a quiet one.
//   The one who dies falls over first (see unitLayer.ts), which is told through deathMarks.ts.
// - Births: a small puff of pale light where a new person or animal appears (not on the low quality setting).
// - Crownings: a golden flash with a ring of sparks and rising glitter where a new ruler stands.
// - Arrows: from a tower an arrow flies to its target on an arc, turning to point the way it goes, with a thin trail behind it; it sticks where it lands for a moment and a few sparks fly.
// - Buildings: flames and smoke where a raider strikes. When one collapses, big pieces of it (planks, stones, tiles) fly out and tumble as they fall, with dust, debris, smoke and embers,
//   and a heap of rubble stays where it stood for a while (not on the low quality setting), besides the ruin that smoulders.
// - Armies: a general wears a gold crown and stands in a ring of his kingdom's colour; soldiers on the march raise dust.
// - Sieges: a bar over a village that is being taken fills in the attacker's colour.
// - Work: wood chips, stone sparks, crop bits and building dust where villagers work.
// How much there is of the sparks, blood and debris follows the quality setting: half as much on low, the usual on medium, and about half as much again on high.
// The layer is hidden when you are zoomed out far, the work effects and generals only show closer in, and the number of particles, swings, arrows and soldiers is capped.
const MAX_PARTICLES = 700;
const MAX_SWINGS = 60;
const MAX_SOLDIERS = 150;
const MAX_GENERALS = 40;
const MAX_WORKERS = 120;
const MAX_BODIES = 70;
const MAX_ARROWS = 60;
const BODY_LIFE = 9;
const BODY_FADE = 2;
// the blood on the ground does not stay as long as a body
const SPLASH_LIFE = 6;
const SMOULDER_MS = 6000;
const MAX_SMOULDERS = 40;
const MAX_EVENTS_PER_FRAME = 40;
// at most this many births show a puff in one frame, so a big spawn does not flood the screen
const MAX_BIRTHS_PER_FRAME = 12;
const MIN_ZOOM = 0.5;
const GENERAL_ZOOM = 0.6;
const WORK_ZOOM = 1.0;
// the capture bar: its width in pixels, and how far above the village center it floats
const BAR_W = 24;
const BAR_LIFT = 34;
// an arrow flies this fast, in pixels a second, and sticks in what it hits for this long, in seconds
const ARROW_SPEED = 260;
const ARROW_STICK = 0.7;
// every fifth blow of a fighter is a heavy one
const HEAVY_EVERY = 5;

const BLOOD = [0xb3262e, 0x8e1c24, 0xd23a3a];
const SPARK = [0xffffff, 0xfff1a8, 0xffc247];
const DEBRIS = [0x5a3a22, 0x7a7a86, 0x3e3226, 0x9a8a70];
const FLAME = [0xff7a1a, 0xffb02e, 0xffe27a];
const CHIPS = [0xc79a5a, 0x8a6a3a, 0xf0dcae];
const ROCK_SPARKS = [0xffffff, 0xd8d8e0, 0xa0a0b0];
const CROP_BITS = [0x8cc63f, 0xf2d35a, 0xb4e05a];
const GOLD = [0xf2c230, 0xfff1a8, 0xffffff];
const BIRTH = [0xf4f0d8, 0xfff1a8, 0xdff4d0];
// the big pieces of a collapsing building: planks, stones, roof tiles
const PIECES = [0x7a5230, 0x9a6a3a, 0x86829a, 0xa6a2b8, 0xb8452e, 0x5a3a22];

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
  // radians a second it turns while it flies (0 for most)
  spin: number;
}

interface Body {
  sprite: Sprite;
  age: number;
  // how long it lies before it is gone (the last two seconds it fades)
  life: number;
}

// an arrow in the air, or stuck where it landed (stuck is the time it has been there, or -1 while it flies)
interface Arrow {
  sprite: Sprite;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  age: number;
  dur: number;
  arc: number;
  stuck: number;
  trail: number;
}

interface Smoulder {
  x: number;
  y: number;
  until: number;
  next: number;
}

// a village that is being taken: where it is (tiles), how far the siege has come (0 to 100) and the colour number of the attacker
interface CaptureMark {
  x: number;
  y: number;
  p: number;
  color: number;
}

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function pickOf(list: number[]): number {
  return list[Math.floor(Math.random() * list.length)];
}

function colorNumber(color: number): number {
  return parseInt(KINGDOM_COLORS[color % KINGDOM_COLORS.length].slice(1), 16);
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

// a crescent of the sword's swing, one picture for each part of it
function swordTexture(frame: number): Texture {
  return canvasTexture(16, 16, (g) => {
    const start = -2.0 + frame * 0.85;
    for (let a = start; a < start + 1.4; a += 0.11) {
      const x = Math.round(8 + Math.cos(a) * 6);
      const y = Math.round(8 + Math.sin(a) * 6);
      g.fillStyle = '#ffe9a0';
      g.fillRect(x, y, 2, 2);
      g.fillStyle = '#ffffff';
      g.fillRect(x, y, 1, 1);
    }
  });
}

// three scratches that appear one after the other
function clawTexture(frame: number): Texture {
  return canvasTexture(14, 14, (g) => {
    for (let k = 0; k <= Math.min(2, frame); k++) {
      for (let s = 0; s < 9; s++) {
        const x = 2 + k * 3 + s;
        const y = 1 + s + (k % 2);
        g.fillStyle = frame === 2 && k === 0 ? '#ffb0a8' : '#ffffff';
        g.fillRect(x, y, 1, 1);
        g.fillStyle = '#d23a3a';
        g.fillRect(x + 1, y, 1, 1);
      }
    }
  });
}

// a small burst of the fists: a star that grows
function fistTexture(frame: number): Texture {
  return canvasTexture(10, 10, (g) => {
    const r = 2 + frame * 2;
    g.fillStyle = '#fff4c2';
    g.fillRect(5 - 1, 5 - r, 2, r * 2);
    g.fillRect(5 - r, 5 - 1, r * 2, 2);
    g.fillStyle = '#ffffff';
    g.fillRect(4, 4, 2, 2);
  });
}

// a fallen person lying down, with the kingdom's colour on the tunic
function bodyTexture(color: number): Texture {
  return canvasTexture(12, 6, (g) => {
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
  });
}

// blood on the ground: an uneven splash of dark red with a few brighter drops, flat and a little see-through
function splashTexture(): Texture {
  return canvasTexture(14, 8, (g) => {
    g.globalAlpha = 0.8;
    g.fillStyle = '#7a1620';
    g.fillRect(3, 2, 8, 4);
    g.fillRect(1, 3, 12, 2);
    g.fillRect(5, 1, 4, 6);
    g.fillStyle = '#a82430';
    g.fillRect(4, 3, 5, 2);
    g.fillRect(10, 2, 2, 1);
    g.fillRect(2, 5, 2, 1);
    g.fillStyle = '#d23a3a';
    g.fillRect(6, 3, 2, 1);
    g.fillRect(12, 4, 1, 1);
  });
}

// an arrow lying along the x axis, pointing right: a shaft, a steel head and white feathers
function arrowTexture(): Texture {
  return canvasTexture(10, 3, (g) => {
    g.fillStyle = '#5a3a22';
    g.fillRect(1, 1, 7, 1);
    g.fillStyle = '#c8cad8';
    g.fillRect(8, 0, 1, 3);
    g.fillRect(9, 1, 1, 1);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 2, 1);
    g.fillRect(0, 2, 2, 1);
  });
}

// the heap of rubble a building leaves: broken planks, stones and tiles in a low pile, with the usual dark outline
function rubbleHeapTexture(): Texture {
  return canvasTexture(22, 11, (g) => {
    const lumps: number[][] = [[2, 6, 7, 4], [8, 4, 8, 6], [14, 6, 6, 4], [5, 3, 5, 3], [11, 1, 5, 3], [16, 4, 4, 3]];
    const colors = ['#5a3a22', '#7a5230', '#86829a', '#a6a2b8', '#9a6a3a', '#68647a'];
    lumps.forEach((l, i) => {
      g.fillStyle = colors[i % colors.length];
      g.fillRect(l[0], l[1], l[2], l[3]);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(l[0], l[1], l[2], 1);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(l[0], l[1] + l[3] - 1, l[2], 1);
    });
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(1, 9, 20, 2);
  });
}

// the general's gold crown with a red stone
function crownTexture(): Texture {
  return canvasTexture(9, 7, (g) => {
    g.fillStyle = '#2a1f2d';
    g.fillRect(0, 1, 9, 6);
    g.fillStyle = '#f2c230';
    g.fillRect(1, 4, 7, 2);
    g.fillRect(1, 2, 1, 2);
    g.fillRect(4, 1, 1, 3);
    g.fillRect(7, 2, 1, 2);
    g.fillStyle = '#fff1a8';
    g.fillRect(1, 4, 7, 1);
    g.fillStyle = '#d23a3a';
    g.fillRect(4, 5, 1, 1);
  });
}

// a thin white ellipse that is tinted with the kingdom's colour and lies under the general's feet
function ringTexture(): Texture {
  return canvasTexture(24, 10, (g) => {
    g.fillStyle = '#ffffff';
    for (let a = 0; a < Math.PI * 2; a += 0.08) g.fillRect(Math.round(12 + Math.cos(a) * 11), Math.round(5 + Math.sin(a) * 4), 1, 1);
  });
}

export class CombatFx {
  private layer = new Container();
  private host: GameRenderer;
  private tickFn = (): void => this.tick();
  private particles: Particle[] = [];
  private spare: Sprite[] = [];
  private swingFrames: Texture[][] = [[], [], []];
  private swingSprites: Sprite[] = [];
  private crownTex: Texture;
  private ringTex: Texture;
  private rubbleTex: Texture;
  private splashTex: Texture;
  private arrowTex: Texture;
  private crowns: Sprite[] = [];
  private rings: Sprite[] = [];
  private bodyTex = new Map<number, Texture>();
  private bodies: Body[] = [];
  private arrows: Arrow[] = [];
  private smoulders: Smoulder[] = [];
  private marks: CaptureMark[] = [];
  private barBacks: Sprite[] = [];
  private barFills: Sprite[] = [];
  // where everyone is, between the last two frames, so the effects follow the walking people smoothly
  private curX = new Float32Array(MAX_UNITS);
  private curY = new Float32Array(MAX_UNITS);
  private prevX = new Float32Array(MAX_UNITS);
  private prevY = new Float32Array(MAX_UNITS);
  private seen = new Uint8Array(MAX_UNITS);
  private flags = new Uint8Array(MAX_UNITS);
  private kindOf = new Uint8Array(MAX_UNITS);
  private colorOf = new Uint8Array(MAX_UNITS);
  private frameTime = 0;
  private frameGap = 60;
  private colors: number[] = [];
  private fighters: number[] = [];
  private soldiers: number[] = [];
  private generals: number[] = [];
  private workers: number[] = [];
  private workBubble = new Uint8Array(MAX_UNITS);
  private lastCycle = new Map<number, number>();
  private lastDust = new Map<number, number>();
  // false until the first frame of the world has been seen, so the people who are there from the start do not all puff in at once
  private started = false;
  private dead = false;

  constructor(r: GameRenderer) {
    this.host = r;
    for (let f = 0; f < 3; f++) {
      this.swingFrames[SWORD].push(swordTexture(f));
      this.swingFrames[CLAW].push(clawTexture(f));
    }
    for (let f = 0; f < 2; f++) this.swingFrames[FIST].push(fistTexture(f));
    this.crownTex = crownTexture();
    this.ringTex = ringTexture();
    this.rubbleTex = rubbleHeapTexture();
    this.splashTex = splashTexture();
    this.arrowTex = arrowTexture();
    r.addEffects(this.layer);
    r.onFrame(this.tickFn);
  }

  // what the simulation reported since the last frame: deaths, arrows, strikes, collapsing buildings and crownings
  addEvents(a: Float32Array): void {
    if (this.dead || !this.layer.visible) return;
    const n = Math.min(Math.floor(a.length / FX_STRIDE), MAX_EVENTS_PER_FRAME);
    for (let e = 0; e < n; e++) {
      const o = e * FX_STRIDE;
      const kind = a[o];
      const x = a[o + 1] * TILE;
      const y = a[o + 2] * TILE;
      if (kind === FX.DEATH) {
        // the unit layer makes the one who died fall over
        markDeath(x, y);
        this.death(x, y, a[o + 3] | 0, a[o + 4] | 0);
      } else if (kind === FX.ARROW) this.arrow(x, y, a[o + 3] * TILE, a[o + 4] * TILE);
      else if (kind === FX.COLLAPSE) this.collapse(x, y);
      else if (kind === FX.STRIKE) this.strike(x, y);
      else if (kind === FX.CROWN) this.crown(x, y);
    }
  }

  // the villages that are being taken, from the wars in the latest stats: each gets a bar in the colour of the kingdom that is taking it
  setCaptures(stats: Stats): void {
    if (this.dead) return;
    const marks: CaptureMark[] = [];
    const wars = stats.wars;
    if (wars) {
      for (const w of wars) {
        let ka = null;
        let kb = null;
        for (const k of stats.list) {
          if (k.id === w.a) ka = k;
          else if (k.id === w.b) kb = k;
        }
        if (!ka || !kb) continue;
        if (w.captureAB > 0) marks.push({ x: kb.x, y: kb.y, p: w.captureAB, color: ka.color });
        if (w.captureBA > 0) marks.push({ x: ka.x, y: ka.y, p: w.captureBA, color: kb.color });
      }
    }
    this.marks = marks;
  }

  // the units of the latest frame: who is fighting, who is a soldier or a general and who is hard at work; kmeta has the colour of every kingdom.
  // A person or animal that was not there in the last frame (and this is not the first frame of the world) gets a birth puff.
  setUnits(f: UnitFrame, kmeta: Int8Array): void {
    if (this.dead) return;
    const now = performance.now();
    this.frameGap = Math.max(30, Math.min(200, now - this.frameTime));
    this.frameTime = now;
    this.colors.length = 0;
    for (let i = 0; i + 1 < kmeta.length; i += 2) this.colors.push(kmeta[i]);
    const seenNow = new Uint8Array(MAX_UNITS);
    this.fighters.length = 0;
    this.soldiers.length = 0;
    this.generals.length = 0;
    this.workers.length = 0;
    const puffs = this.started && this.layer.visible && windTuning.quality !== 'low';
    let births = 0;
    for (let k = 0; k < f.n; k++) {
      const id = f.id[k];
      if (this.seen[id]) {
        this.prevX[id] = this.curX[id];
        this.prevY[id] = this.curY[id];
      } else {
        this.prevX[id] = f.x[k];
        this.prevY[id] = f.y[k];
        if (puffs && f.kind[k] < 7 && births < MAX_BIRTHS_PER_FRAME) {
          births++;
          this.birth(f.x[k] * TILE, f.y[k] * TILE);
        }
      }
      this.curX[id] = f.x[k];
      this.curY[id] = f.y[k];
      seenNow[id] = 1;
      this.flags[id] = f.flags[k];
      this.kindOf[id] = f.kind[k];
      const kd = f.kingdom[k];
      this.colorOf[id] = kd >= 0 && kd < this.colors.length ? this.colors[kd] & 255 : 0;
      const bubble = f.bubble[k];
      if (bubble === BUB.FIGHT) {
        if (this.fighters.length < MAX_SWINGS) this.fighters.push(id);
      } else if (f.kind[k] < 4 && (f.flags[k] & 4) !== 0 && (bubble === BUB.WOOD || bubble === BUB.STONE || bubble === BUB.FARM || bubble === BUB.BUILD)) {
        if (this.workers.length < MAX_WORKERS) {
          this.workers.push(id);
          this.workBubble[id] = bubble;
        }
      }
      if (f.role[k] === ROLE.SOLDIER && f.kind[k] < 4) {
        // a soldier's kind is marked with bit 7, which tells a sword from a fist
        this.kindOf[id] = f.kind[k] | 128;
        if (this.soldiers.length < MAX_SOLDIERS) this.soldiers.push(id);
        // bit 3 of the flags marks a general
        if ((f.flags[k] & 8) !== 0 && this.generals.length < MAX_GENERALS) this.generals.push(id);
      }
    }
    this.seen = seenNow;
    this.started = true;
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.host.offFrame(this.tickFn);
    this.host.removeEffects(this.layer);
    this.layer.destroy({ children: true });
    for (const list of this.swingFrames) for (const t of list) t.destroy(true);
    this.crownTex.destroy(true);
    this.ringTex.destroy(true);
    this.rubbleTex.destroy(true);
    this.splashTex.destroy(true);
    this.arrowTex.destroy(true);
    this.bodyTex.forEach((t) => t.destroy(true));
  }

  // ---- making things ----

  // how much there is of sparks, blood and debris: half on low, the usual on medium, about half as much again on high
  private amount(n: number): number {
    const q = windTuning.quality;
    const f = q === 'low' ? 0.5 : q === 'high' ? 1.4 : 1;
    return Math.max(1, Math.round(n * f));
  }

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
    this.particles.push({ sprite: s, x, y, vx, vy, gravity, life, max: life, size, grow, alpha, sparks, spin: 0 });
  }

  // a big piece that turns as it flies: a plank, a stone or a tile of a building that has come down
  private piece(x: number, y: number, vx: number, vy: number, life: number, size: number, color: number, gravity: number, spin: number): void {
    const before = this.particles.length;
    this.emit(x, y, vx, vy, life, size, color, gravity, 0, 1, false);
    if (this.particles.length > before) this.particles[this.particles.length - 1].spin = spin;
  }

  private burst(x: number, y: number, count: number, speed: number, colors: number[]): void {
    const n = this.amount(count);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      const v = rnd(speed * 0.4, speed);
      this.emit(x, y, Math.cos(a) * v, Math.sin(a) * v - 10, rnd(0.18, 0.4), 1.5, pickOf(colors), 90, 0, 1, false);
    }
  }

  private flash(x: number, y: number, size = 3, grow = 6): void {
    this.emit(x, y, 0, 0, 0.12, size, 0xffffff, 0, grow, 0.9, false);
  }

  // a new person or animal: a soft puff of pale light with a few sparkles rising from it
  private birth(x: number, y: number): void {
    this.emit(x, y - 4, 0, 0, 0.45, 4, 0xf4f0d8, 0, 9, 0.55, false);
    for (let i = 0; i < 5; i++) this.emit(x + rnd(-4, 4), y - 3, rnd(-8, 8), rnd(-22, -8), rnd(0.4, 0.8), 1.5, pickOf(BIRTH), 0, 0, 1, false);
  }

  // a new ruler is crowned: a bright flash, a ring of gold sparks that spreads out, and glitter that rises and fades (half as much on the low quality setting)
  private crown(x: number, y: number): void {
    const low = windTuning.quality === 'low';
    const cy = y - 8;
    this.emit(x, cy, 0, 0, 0.4, 4, 0xfff1a8, 0, 22, 0.8, false);
    this.flash(x, cy);
    const ring = low ? 8 : 16;
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2;
      this.emit(x, cy, Math.cos(a) * 42, Math.sin(a) * 30, 0.7, 2, pickOf(GOLD), 0, 0, 1, false);
    }
    const glitter = low ? 4 : 9;
    for (let i = 0; i < glitter; i++) this.emit(x + rnd(-6, 6), cy + rnd(-2, 4), rnd(-8, 8), rnd(-42, -18), rnd(0.8, 1.4), 1.5, pickOf(GOLD), 0, 0, 1, false);
  }

  private death(x: number, y: number, color: number, flags: number): void {
    const violent = (flags & 1) !== 0;
    const animal = (flags & 2) !== 0;
    if (violent) {
      const drops = this.amount(animal ? 5 : 9);
      for (let i = 0; i < drops; i++) this.emit(x, y - 6, rnd(-30, 30), rnd(-55, -8), 0.45, 1.5, pickOf(BLOOD), 150, 0, 1, false);
      for (let i = 0; i < 4; i++) this.emit(x + rnd(-3, 3), y - 3, rnd(-8, 8), rnd(-8, 0), 0.7, 3, 0xcfc8c0, 0, 3, 0.6, false);
      if (!animal) this.addBody(x, y, color);
      // the blood on the ground, under the body
      this.addLying(this.splashTex, x + rnd(-2, 2), y, SPLASH_LIFE);
    } else {
      // a quiet death: a few pale wisps rising
      for (let i = 0; i < 5; i++) this.emit(x + rnd(-3, 3), y - 6, rnd(-4, 4), rnd(-18, -8), 1.1, 2, 0xffffff, 0, 1.5, 0.8, false);
    }
  }

  private addBody(x: number, y: number, color: number): void {
    const key = color % KINGDOM_COLORS.length;
    let tex = this.bodyTex.get(key);
    if (!tex) {
      tex = bodyTexture(key);
      this.bodyTex.set(key, tex);
    }
    this.addLying(tex, x, y - 1, BODY_LIFE);
  }

  // something that lies on the ground for a while and then fades: a body, a splash of blood or the rubble of a building. The oldest goes first when there are too many.
  private addLying(tex: Texture, x: number, y: number, life: number): void {
    if (this.bodies.length >= MAX_BODIES) {
      const old = this.bodies.shift() as Body;
      this.layer.removeChild(old.sprite);
      old.sprite.destroy();
    }
    const s = new Sprite(tex);
    s.anchor.set(0.5, 0.5);
    s.position.set(x, y);
    // they lie under the particles but over the ground
    this.layer.addChildAt(s, 0);
    this.bodies.push({ sprite: s, age: 0, life });
  }

  // an arrow leaves a tower for its target: it flies on an arc (higher for a long shot) and stays in the target for a moment where it lands
  private arrow(x: number, y: number, tx: number, ty: number): void {
    if (this.arrows.length >= MAX_ARROWS) {
      const old = this.arrows.shift() as Arrow;
      this.layer.removeChild(old.sprite);
      old.sprite.destroy();
    }
    const sx = x;
    const sy = y - 14;
    const ey = ty - 6;
    const dist = Math.hypot(tx - sx, ey - sy);
    const s = new Sprite(this.arrowTex);
    s.anchor.set(0.5);
    s.position.set(sx, sy);
    this.layer.addChild(s);
    this.arrows.push({ sprite: s, sx, sy, tx, ty: ey, age: 0, dur: Math.max(0.2, Math.min(0.5, dist / ARROW_SPEED)), arc: Math.min(14, dist * 0.12), stuck: -1, trail: 0 });
  }

  private updateArrows(dt: number): void {
    let keep = 0;
    for (let i = 0; i < this.arrows.length; i++) {
      const a = this.arrows[i];
      if (a.stuck < 0) {
        a.age += dt;
        const u = Math.min(1, a.age / a.dur);
        const x = a.sx + (a.tx - a.sx) * u;
        const y = a.sy + (a.ty - a.sy) * u - Math.sin(Math.PI * u) * a.arc;
        // it points along the way it goes: the slope of the line plus the slope of the arc
        const vy = a.ty - a.sy - a.arc * Math.PI * Math.cos(Math.PI * u);
        a.sprite.position.set(Math.round(x), Math.round(y));
        a.sprite.rotation = Math.atan2(vy, a.tx - a.sx);
        a.trail -= dt;
        if (a.trail <= 0 && windTuning.quality !== 'low') {
          a.trail = 0.04;
          this.emit(x, y, 0, 0, 0.18, 1, 0xd8c8a0, 0, 0, 0.55, false);
        }
        if (u >= 1) {
          a.stuck = 0;
          this.burst(a.tx, a.ty, 4, 40, SPARK);
        }
      } else {
        a.stuck += dt;
        if (a.stuck >= ARROW_STICK) {
          this.layer.removeChild(a.sprite);
          a.sprite.destroy();
          continue;
        }
        a.sprite.alpha = a.stuck > ARROW_STICK - 0.25 ? (ARROW_STICK - a.stuck) / 0.25 : 1;
      }
      this.arrows[keep++] = a;
    }
    this.arrows.length = keep;
  }

  // a raider hits a building that holds: a few flames lick up, smoke rises, wood and stone fly
  private strike(x: number, y: number): void {
    for (let i = 0; i < 3; i++) this.emit(x + rnd(-6, 6), y - 4, rnd(-3, 3), rnd(-24, -12), rnd(0.5, 0.9), 3, pickOf(FLAME), 0, -1.5, 0.95, false);
    for (let i = 0; i < 2; i++) this.emit(x + rnd(-5, 5), y - 8, rnd(-3, 3), rnd(-12, -6), rnd(1.2, 1.8), 3, 0x4a4650, 0, 4, 0.55, false);
    const bits = this.amount(3);
    for (let i = 0; i < bits; i++) this.emit(x, y - 4, rnd(-30, 30), rnd(-45, -15), 0.4, 1.5, pickOf(DEBRIS), 180, 0, 1, false);
    this.flash(x + rnd(-4, 4), y - 5);
  }

  // a building comes down: big pieces fly up and out and tumble, small bits and dust follow, smoke and embers rise, a heap of rubble is left and the ruin smoulders
  private collapse(x: number, y: number): void {
    const low = windTuning.quality === 'low';
    const pieces = this.amount(9);
    for (let i = 0; i < pieces; i++) this.piece(x + rnd(-8, 8), y - 6, rnd(-36, 36), rnd(-85, -30), rnd(0.8, 1.3), rnd(3, 5), pickOf(PIECES), 230, rnd(-9, 9));
    for (let i = 0; i < 14; i++) this.emit(x + rnd(-10, 10), y + rnd(-6, 6), rnd(-12, 12), rnd(-10, -2), rnd(0.7, 1.4), 4, 0xb9aa94, 0, 5, 0.75, false);
    const bits = this.amount(10);
    for (let i = 0; i < bits; i++) this.emit(x + rnd(-4, 4), y - 4, rnd(-40, 40), rnd(-70, -20), 0.6, 2, pickOf(DEBRIS), 200, 0, 1, false);
    for (let i = 0; i < 8; i++) this.emit(x + rnd(-6, 6), y - 6, rnd(-4, 4), rnd(-14, -6), rnd(1.8, 2.8), 4, 0x4a4650, 0, 6, 0.6, false);
    for (let i = 0; i < 6; i++) this.emit(x + rnd(-4, 4), y - 6, rnd(-18, 18), rnd(-45, -15), 0.8, 1.5, 0xffa030, 40, 0, 1, false);
    for (let i = 0; i < 3; i++) this.emit(x + rnd(-6, 6), y - 3, rnd(-3, 3), rnd(-22, -12), rnd(0.6, 1), 3, pickOf(FLAME), 0, -1.5, 0.95, false);
    if (!low) this.addLying(this.rubbleTex, x, y - 3, BODY_LIFE);
    // the ruin smoulders for a few seconds
    if (this.smoulders.length >= MAX_SMOULDERS) this.smoulders.shift();
    const now = performance.now();
    this.smoulders.push({ x, y, until: now + SMOULDER_MS, next: now + 300 });
  }

  // ---- the passing of time ----

  private tick(): void {
    if (this.dead) return;
    const zoom = this.host.getZoom();
    this.layer.visible = zoom >= MIN_ZOOM;
    if (!this.layer.visible) return;
    const now = performance.now();
    const dt = Math.min(0.1, this.host.frameMs() / 1000);
    const t = Math.min(1, Math.max(0, (now - this.frameTime) / this.frameGap));
    this.updateParticles(dt);
    this.updateArrows(dt);
    this.updateBodies(dt);
    this.updateSmoulders(now);
    this.updateSwings(now, t);
    this.updateGenerals(now, t, zoom >= GENERAL_ZOOM);
    this.updateCaptures();
    this.updateMarch(now, t);
    if (zoom >= WORK_ZOOM) this.updateWork(now, t);
  }

  private updateParticles(dt: number): void {
    let keep = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (p.sparks) this.burst(p.x, p.y, 5, 50, SPARK);
        p.sprite.visible = false;
        this.spare.push(p.sprite);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      const t = p.life / p.max;
      const size = Math.max(0.5, p.size + p.grow * (1 - t));
      p.sprite.position.set(Math.round(p.x), Math.round(p.y));
      if (p.spin !== 0) p.sprite.rotation += p.spin * dt;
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
      if (b.age >= b.life) {
        this.layer.removeChild(b.sprite);
        b.sprite.destroy();
        continue;
      }
      b.sprite.alpha = b.age > b.life - BODY_FADE ? (b.life - b.age) / BODY_FADE : 1;
      this.bodies[keep++] = b;
    }
    this.bodies.length = keep;
  }

  private updateSmoulders(now: number): void {
    let keep = 0;
    for (let i = 0; i < this.smoulders.length; i++) {
      const s = this.smoulders[i];
      if (now >= s.until) continue;
      if (now >= s.next) {
        s.next = now + 320;
        this.emit(s.x + rnd(-5, 5), s.y - 5, rnd(-3, 3), rnd(-12, -6), rnd(1.2, 2), 3, 0x4a4650, 0, 5, 0.5, false);
        if (Math.random() < 0.35) this.emit(s.x + rnd(-4, 4), s.y - 3, rnd(-4, 4), rnd(-16, -8), 0.6, 1.5, 0xffa030, 0, -0.5, 0.9, false);
      }
      this.smoulders[keep++] = s;
    }
    this.smoulders.length = keep;
  }

  // a dark bar over every village that is being taken, filling from the left in the attacker's colour
  private updateCaptures(): void {
    const n = this.marks.length;
    for (let j = 0; j < n; j++) {
      let back = this.barBacks[j];
      let fill = this.barFills[j];
      if (!back || !fill) {
        back = new Sprite(Texture.WHITE);
        back.anchor.set(0.5);
        back.tint = 0x2a1f2d;
        back.width = BAR_W + 2;
        back.height = 6;
        fill = new Sprite(Texture.WHITE);
        fill.anchor.set(0, 0.5);
        fill.height = 4;
        this.layer.addChild(back);
        this.layer.addChild(fill);
        this.barBacks[j] = back;
        this.barFills[j] = fill;
      }
      const m = this.marks[j];
      const cx = m.x * TILE + TILE / 2;
      const cy = m.y * TILE - BAR_LIFT;
      back.visible = true;
      back.position.set(Math.round(cx), Math.round(cy));
      fill.visible = true;
      fill.tint = colorNumber(m.color);
      fill.width = Math.max(1, Math.round((BAR_W * Math.min(100, m.p)) / 100));
      fill.position.set(Math.round(cx - BAR_W / 2), Math.round(cy));
    }
    for (let j = n; j < this.barBacks.length; j++) {
      this.barBacks[j].visible = false;
      this.barFills[j].visible = false;
    }
  }

  // where someone is right now, between the last two frames
  private px(id: number, t: number): number {
    return (this.prevX[id] + (this.curX[id] - this.prevX[id]) * t) * TILE;
  }

  private py(id: number, t: number): number {
    return (this.prevY[id] + (this.curY[id] - this.prevY[id]) * t) * TILE;
  }

  private swingKind(id: number): number {
    const kind = this.kindOf[id];
    return swingKindOf(kind & 127, (kind & 128) !== 0);
  }

  // everyone who is fighting swings out of step with the others; where the swing lands there is a flash, and sparks (swords), blood (claws) or dust (fists).
  // One blow in five is a heavy one: a bigger flash and twice the sparks, blood or dust.
  private updateSwings(now: number, t: number): void {
    const n = this.fighters.length;
    for (let j = 0; j < n; j++) {
      let s = this.swingSprites[j];
      if (!s) {
        s = new Sprite(this.swingFrames[SWORD][0]);
        s.anchor.set(0.5);
        this.layer.addChild(s);
        this.swingSprites[j] = s;
      }
      const id = this.fighters[j];
      const type = this.swingKind(id);
      const period = SWING_MS[type];
      const phase = swingPhase(now, id, period);
      const cycle = Math.floor((now + id * 137) / period);
      const frames = this.swingFrames[type];
      const frame = Math.min(frames.length - 1, Math.floor(phase / (period / 3)));
      const dir = (this.flags[id] & 1) === 1 ? -1 : 1;
      const x = this.px(id, t);
      const y = this.py(id, t);
      const heavy = (cycle + id) % HEAVY_EVERY === 0;
      s.visible = true;
      s.texture = frames[frame];
      s.scale.x = heavy ? dir * 1.25 : dir;
      s.scale.y = heavy ? 1.25 : 1;
      s.position.set(Math.round(x + dir * 7), Math.round(y - 6));
      if (this.lastCycle.get(id) !== cycle) {
        this.lastCycle.set(id, cycle);
        const ix = x + dir * 9;
        const iy = y - 6;
        if (heavy) this.flash(ix, iy, 5, 10);
        else this.flash(ix, iy);
        const k = heavy ? 2 : 1;
        if (type === SWORD) this.burst(ix, iy, 3 * k, 38, SPARK);
        else if (type === CLAW) this.burst(ix, iy, 3 * k, 30, BLOOD);
        else this.emit(ix, iy, rnd(-6, 6), rnd(-8, -2), 0.4, heavy ? 3.5 : 2.5, 0xcfc8c0, 0, 3, 0.6, false);
      }
    }
    for (let j = n; j < this.swingSprites.length; j++) this.swingSprites[j].visible = false;
    if (this.lastCycle.size > 800) this.lastCycle.clear();
  }

  // a general wears a gold crown that bobs a little, and stands in a ring of his kingdom's colour
  private updateGenerals(now: number, t: number, show: boolean): void {
    const n = show ? this.generals.length : 0;
    for (let j = 0; j < n; j++) {
      let crown = this.crowns[j];
      let ring = this.rings[j];
      if (!crown || !ring) {
        ring = new Sprite(this.ringTex);
        ring.anchor.set(0.5);
        ring.alpha = 0.7;
        crown = new Sprite(this.crownTex);
        crown.anchor.set(0.5, 1);
        this.layer.addChild(ring);
        this.layer.addChild(crown);
        this.rings[j] = ring;
        this.crowns[j] = crown;
      }
      const id = this.generals[j];
      const x = this.px(id, t);
      const y = this.py(id, t);
      ring.visible = true;
      ring.tint = colorNumber(this.colorOf[id]);
      ring.position.set(Math.round(x), Math.round(y + 1));
      crown.visible = true;
      crown.position.set(Math.round(x), Math.round(y - 15 + Math.sin(now / 280 + id) * 1));
    }
    for (let j = n; j < this.crowns.length; j++) {
      this.crowns[j].visible = false;
      this.rings[j].visible = false;
    }
  }

  // soldiers on the march raise dust at their heels
  private updateMarch(now: number, t: number): void {
    const n = this.soldiers.length;
    for (let j = 0; j < n; j++) {
      const id = this.soldiers[j];
      if ((this.flags[id] & 2) === 0) continue;
      const cycle = Math.floor((now + id * 71) / 380);
      if (this.lastDust.get(id) === cycle) continue;
      this.lastDust.set(id, cycle);
      const dir = (this.flags[id] & 1) === 1 ? -1 : 1;
      this.emit(this.px(id, t) - dir * 3, this.py(id, t) + 1, -dir * 5, -3, 0.5, 2.5, 0xcfc4a8, 0, 3, 0.5, false);
    }
    if (this.lastDust.size > 800) this.lastDust.clear();
  }

  // villagers at work: wood chips fly from the axe, sparks from the pick, bits of crop from the field and dust from the hammer
  private updateWork(now: number, t: number): void {
    const n = this.workers.length;
    for (let j = 0; j < n; j++) {
      const id = this.workers[j];
      const bubble = this.workBubble[id];
      const period = bubble === BUB.WOOD ? 700 : bubble === BUB.STONE ? 650 : bubble === BUB.FARM ? 900 : 550;
      const cycle = Math.floor((now + id * 91) / period);
      const key = id + 100000;
      if (this.lastCycle.get(key) === cycle) continue;
      this.lastCycle.set(key, cycle);
      const dir = (this.flags[id] & 1) === 1 ? -1 : 1;
      const x = this.px(id, t) + dir * 6;
      const y = this.py(id, t) - 5;
      if (bubble === BUB.WOOD) {
        for (let i = 0; i < 3; i++) this.emit(x, y, dir * rnd(8, 24), rnd(-35, -12), 0.35, 1.5, pickOf(CHIPS), 120, 0, 1, false);
      } else if (bubble === BUB.STONE) {
        for (let i = 0; i < 3; i++) this.emit(x, y, dir * rnd(6, 22), rnd(-30, -8), 0.3, 1.5, pickOf(ROCK_SPARKS), 110, 0, 1, false);
        this.emit(x, y + 1, 0, rnd(-6, -2), 0.5, 2, 0xb0aab8, 0, 3, 0.5, false);
      } else if (bubble === BUB.FARM) {
        for (let i = 0; i < 2; i++) this.emit(x - dir * 2, y + 2, rnd(-6, 6), rnd(-20, -8), 0.5, 1.5, pickOf(CROP_BITS), 60, 0, 1, false);
      } else {
        this.emit(x, y + 2, dir * rnd(2, 8), rnd(-8, -2), 0.5, 2.5, 0xc9b690, 0, 3, 0.55, false);
        this.emit(x, y, dir * rnd(6, 16), rnd(-22, -8), 0.3, 1.5, pickOf(CHIPS), 120, 0, 1, false);
      }
    }
  }
}
