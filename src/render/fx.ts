import { Container, Sprite, Texture } from 'pixi.js';
import { T, B, R, TILE } from '../shared/constants';
import { BX } from '../shared/buildings';
import type { TileArrays } from '../shared/protocol';

// Small moving things drawn over the baked map so it feels alive: water glints and foam streaks on the shores,
// snow sparkles, leaves catching the light, lava embers, chimney smoke and a few birds.
const GLINT = 0;
const FOAM = 1;
const SPARK = 2;
const LEAF = 3;
const EMBER = 4;
const SMOKE = 5;

const LOW_POOL = 240;
const HIGH_POOL = 170;
const BIRDS = 4;

interface Particle {
  s: Sprite;
  on: boolean;
  kind: number;
  age: number;
  life: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  peak: number;
  tint: number;
  tint2: number;
}

interface Bird {
  a: Sprite;
  b: Sprite;
  on: boolean;
  x: number;
  y: number;
  vx: number;
  phase: number;
}

function lerpColor(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
  return (r << 16) | (g << 8) | bl;
}

function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function makePool(layer: Container, count: number): Particle[] {
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const s = new Sprite(Texture.WHITE);
    s.anchor.set(0.5);
    s.visible = false;
    layer.addChild(s);
    out.push({ s, on: false, kind: 0, age: 0, life: 1, x: 0, y: 0, vx: 0, vy: 0, size: 1, grow: 0, peak: 1, tint: 0xffffff, tint2: 0xffffff });
  }
  return out;
}

export class Fx {
  private low: Container;
  private high: Container;
  private lowPool: Particle[];
  private highPool: Particle[];
  private birds: Bird[] = [];
  private tiles: TileArrays | null = null;
  private lava: number[] = [];
  private chimneys: number[] = [];
  private lastScan = -1e9;
  private last = 0;
  private tries = 0;
  private emberAcc = 0;
  private smokeAcc = 0;
  private birdAcc = 0;

  constructor(low: Container, high: Container) {
    this.low = low;
    this.high = high;
    this.lowPool = makePool(low, LOW_POOL);
    this.highPool = makePool(high, HIGH_POOL);
    for (let i = 0; i < BIRDS; i++) {
      const a = new Sprite(Texture.WHITE);
      const b = new Sprite(Texture.WHITE);
      a.anchor.set(1, 0.5);
      b.anchor.set(0, 0.5);
      a.tint = 0x2a1f2d;
      b.tint = 0x2a1f2d;
      a.visible = false;
      b.visible = false;
      high.addChild(a);
      high.addChild(b);
      this.birds.push({ a, b, on: false, x: 0, y: 0, vx: 0, phase: 0 });
    }
  }

  setTiles(tiles: TileArrays): void {
    this.tiles = tiles;
    this.lastScan = -1e9;
  }

  // lava and chimneys change rarely, so they are listed again every few seconds instead of every frame
  private scan(now: number): void {
    const t = this.tiles;
    if (!t || now - this.lastScan < 3000) return;
    this.lastScan = now;
    const n = t.size;
    const lava: number[] = [];
    const chim: number[] = [];
    for (let i = 0; i < n * n; i++) {
      if (t.type[i] === T.LAVA) lava.push(i);
      const b = t.bld[i];
      if (b === 0) continue;
      if (b === B.HOUSE && (t.bvar[i] & 3) === 0 && t.bvar[i] >> 2 >= 1) chim.push(i);
      else if ((b === BX.SMITHY || b === BX.BREWERY || b === BX.TAVERN) && (t.bvar[i] & 3) === 0) chim.push(i);
    }
    this.lava = lava;
    this.chimneys = chim;
  }

  private free(pool: Particle[]): Particle | null {
    for (let i = 0; i < pool.length; i++) if (!pool[i].on) return pool[i];
    return null;
  }

  private launch(p: Particle, kind: number, x: number, y: number, vx: number, vy: number, size: number, grow: number, life: number, peak: number, tint: number, tint2: number): void {
    p.on = true;
    p.kind = kind;
    p.age = 0;
    p.life = life;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.grow = grow;
    p.peak = peak;
    p.tint = tint;
    p.tint2 = tint2;
    p.s.visible = true;
  }

  private land(i: number): boolean {
    return (this.tiles as TileArrays).type[i] > T.OCEAN;
  }

  // one attempt at a glint, foam streak, sparkle or leaf glint on a random tile in view
  private tryLow(vx0: number, vy0: number, vx1: number, vy1: number): void {
    const t = this.tiles as TileArrays;
    const n = t.size;
    const tx = Math.floor(rand(vx0, vx1) / TILE);
    const ty = Math.floor(rand(vy0, vy1) / TILE);
    if (tx < 0 || ty < 0 || tx >= n || ty >= n) return;
    const i = ty * n + tx;
    const type = t.type[i];
    if (type <= T.OCEAN) {
      let dx = 0;
      let dy = 0;
      if (tx > 0 && this.land(i - 1)) dx = -1;
      else if (tx < n - 1 && this.land(i + 1)) dx = 1;
      else if (ty > 0 && this.land(i - n)) dy = -1;
      else if (ty < n - 1 && this.land(i + n)) dy = 1;
      if (dx !== 0 || dy !== 0) {
        // a short white streak that drifts onto the beach and fades, like a small wave
        if (Math.random() > 0.35) return;
        const p = this.free(this.lowPool);
        if (!p) return;
        const along = rand(2, 14);
        const x = tx * TILE + 8 + dx * rand(2, 6) + (dy !== 0 ? along - 8 : 0);
        const y = ty * TILE + 8 + dy * rand(2, 6) + (dx !== 0 ? along - 8 : 0);
        this.launch(p, FOAM, x, y, dx * 5, dy * 5, 3, 0, rand(1.0, 1.8), 0.85, 0xf4fcff, 0xf4fcff);
        return;
      }
      if (Math.random() > 0.14) return;
      const p = this.free(this.lowPool);
      if (!p) return;
      this.launch(p, GLINT, tx * TILE + rand(1, 15), ty * TILE + rand(1, 15), 0, 0, Math.random() < 0.3 ? 2 : 1, 0, rand(0.5, 1.1), 0.9, 0xffffff, 0xcfeeff);
    } else if (type === T.SNOW) {
      if (Math.random() > 0.1) return;
      const p = this.free(this.lowPool);
      if (!p) return;
      this.launch(p, SPARK, tx * TILE + rand(1, 15), ty * TILE + rand(1, 15), 0, 0, 1, 0, rand(0.4, 0.9), 1, 0xffffff, 0xdde6f2);
    } else if (t.res[i] === R.TREE && t.bld[i] === 0) {
      if (Math.random() > 0.06) return;
      const p = this.free(this.lowPool);
      if (!p) return;
      this.launch(p, LEAF, tx * TILE + rand(3, 13), ty * TILE + rand(0, 6), 0, 0, 1, 0, rand(0.5, 1.2), 0.8, 0xe4f7a8, 0xb4e07a);
    }
  }

  private inView(x: number, y: number, vx0: number, vy0: number, vx1: number, vy1: number): boolean {
    return x >= vx0 - 16 && x <= vx1 + 16 && y >= vy0 - 24 && y <= vy1 + 16;
  }

  private tickParticles(pool: Particle[], dt: number): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.on) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.on = false;
        p.s.visible = false;
        continue;
      }
      const k = p.age / p.life;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      let a: number;
      if (p.kind === SMOKE) a = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * p.peak;
      else if (p.kind === EMBER) a = (1 - k) * p.peak;
      else a = (k < 0.5 ? k * 2 : (1 - k) * 2) * p.peak;
      const size = p.size + p.grow * p.age;
      p.s.x = p.x;
      p.s.y = p.y;
      p.s.alpha = a;
      p.s.tint = k < 0.5 ? lerpColor(p.tint, p.tint2, k * 2) : p.tint2;
      if (p.kind === FOAM) {
        p.s.width = size + 1;
        p.s.height = 1;
      } else {
        p.s.width = size;
        p.s.height = size;
      }
    }
  }

  private tickBirds(dt: number, now: number, vx0: number, vy0: number, vx1: number, vy1: number): void {
    this.birdAcc += dt;
    if (this.birdAcc > 7) {
      this.birdAcc = 0;
      for (const b of this.birds) {
        if (b.on) continue;
        const east = Math.random() < 0.5;
        b.on = true;
        b.x = east ? vx0 - 12 : vx1 + 12;
        b.y = rand(vy0 + 10, vy1 - 10);
        b.vx = (east ? 1 : -1) * rand(14, 24);
        b.phase = Math.random() * 6;
        b.a.visible = true;
        b.b.visible = true;
        break;
      }
    }
    for (const b of this.birds) {
      if (!b.on) continue;
      b.x += b.vx * dt;
      b.y += Math.sin(now / 900 + b.phase) * 3 * dt;
      if (b.x < vx0 - 40 || b.x > vx1 + 40) {
        b.on = false;
        b.a.visible = false;
        b.b.visible = false;
        continue;
      }
      // two small wings that flap
      const flap = Math.sin(now / 110 + b.phase) * 0.6;
      b.a.x = b.x;
      b.a.y = b.y;
      b.b.x = b.x;
      b.b.y = b.y;
      b.a.width = 3;
      b.a.height = 1;
      b.b.width = 3;
      b.b.height = 1;
      b.a.rotation = flap;
      b.b.rotation = -flap;
    }
  }

  update(now: number, vx0: number, vy0: number, vx1: number, vy1: number, alpha: number): void {
    const dt = this.last === 0 ? 0.016 : Math.min(0.06, (now - this.last) / 1000);
    this.last = now;
    const on = alpha > 0 && this.tiles !== null;
    this.low.visible = on;
    this.high.visible = on;
    if (!on) return;
    this.low.alpha = alpha;
    this.high.alpha = alpha;
    this.scan(now);

    const viewTiles = ((vx1 - vx0) * (vy1 - vy0)) / (TILE * TILE);
    this.tries += dt * Math.min(520, viewTiles * 2.5);
    while (this.tries >= 1) {
      this.tries -= 1;
      this.tryLow(vx0, vy0, vx1, vy1);
    }

    if (this.lava.length > 0) {
      this.emberAcc += dt * 26;
      while (this.emberAcc >= 1) {
        this.emberAcc -= 1;
        const i = this.lava[Math.floor(Math.random() * this.lava.length)];
        const n = (this.tiles as TileArrays).size;
        const x = (i % n) * TILE + rand(2, 14);
        const y = Math.floor(i / n) * TILE + rand(2, 14);
        if (!this.inView(x, y, vx0, vy0, vx1, vy1)) continue;
        const p = this.free(this.highPool);
        if (p) this.launch(p, EMBER, x, y, rand(-4, 4), rand(-22, -10), Math.random() < 0.3 ? 2 : 1, 0, rand(0.7, 1.5), 1, 0xffcf3a, 0xb83a14);
      }
    }

    if (this.chimneys.length > 0) {
      this.smokeAcc += dt * Math.min(40, 6 + this.chimneys.length * 0.35);
      while (this.smokeAcc >= 1) {
        this.smokeAcc -= 1;
        const i = this.chimneys[Math.floor(Math.random() * this.chimneys.length)];
        const n = (this.tiles as TileArrays).size;
        const x = (i % n) * TILE + 22;
        const y = Math.floor(i / n) * TILE + 2;
        if (!this.inView(x, y, vx0, vy0, vx1, vy1)) continue;
        const p = this.free(this.highPool);
        if (p) this.launch(p, SMOKE, x, y, rand(2, 5), rand(-9, -5), 2, 1.6, rand(2.2, 3.4), 0.55, 0xe8e4ee, 0xa8a4b4);
      }
    }

    this.tickParticles(this.lowPool, dt);
    this.tickParticles(this.highPool, dt);
    this.tickBirds(dt, now, vx0, vy0, vx1, vy1);
  }
}
