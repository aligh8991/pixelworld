import { Container, Sprite, Texture } from 'pixi.js';
import { TILE } from '../shared/constants';
import { getFireData } from './weatherFx';
import { skyAtDay, newSky } from './sky';
import type { GameRenderer } from './GameRenderer';

// What a fire gives off besides its flames (the flames flicker in weatherFx.ts): a warm light on the ground that flickers and is much stronger at night,
// smoke that rises in grey puffs, drifts with the wind, grows and fades, and ash: dark flecks that float up and away, with a few glowing embers among them.
// Nothing here touches the simulation. It follows the burning tiles on screen, caps every kind of particle, and shows when you are zoomed in a little.
const MIN_ZOOM = 0.45;
const MAX_LIGHTS = 120;
const MAX_SMOKE = 120;
const MAX_ASH = 140;

interface Bit {
  sprite: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  // 0 smoke, 1 ash, 2 ember
  kind: number;
  phase: number;
}

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function radialTexture(size: number, inner: string, middle: string): Texture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.5, middle);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(c);
}

export class FireFx {
  private host: GameRenderer;
  private lightLayer = new Container();
  private smokeLayer = new Container();
  private emberLayer = new Container();
  private root = new Container();
  private glowTex: Texture;
  private smokeTex: Texture;
  private tickFn = (): void => this.tick();
  private lights: Sprite[] = [];
  private bits: Bit[] = [];
  private spare: Sprite[][] = [[], [], []];
  private owedSmoke = 0;
  private owedAsh = 0;
  private sky = newSky();
  private dead = false;

  constructor(r: GameRenderer) {
    this.host = r;
    this.glowTex = radialTexture(64, 'rgba(255,190,90,0.95)', 'rgba(255,120,40,0.4)');
    this.smokeTex = radialTexture(32, 'rgba(90,90,98,0.9)', 'rgba(70,70,78,0.45)');
    // the light adds to what is under it, the embers too
    this.lightLayer.blendMode = 'add';
    this.emberLayer.blendMode = 'add';
    this.root.addChild(this.lightLayer);
    this.root.addChild(this.smokeLayer);
    this.root.addChild(this.emberLayer);
    r.addEffects(this.root);
    r.onFrame(this.tickFn);
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.host.offFrame(this.tickFn);
    this.host.removeEffects(this.root);
    this.root.destroy({ children: true });
  }

  private layerOf(kind: number): Container {
    return kind === 2 ? this.emberLayer : this.smokeLayer;
  }

  private emit(kind: number, x: number, y: number): void {
    const count = this.bits.reduce((n, b) => n + (b.kind === 0 ? 1 : 0), 0);
    if (kind === 0 && count >= MAX_SMOKE) return;
    if (kind !== 0 && this.bits.length - count >= MAX_ASH) return;
    let s = this.spare[kind].pop();
    if (!s) {
      s = new Sprite(kind === 0 ? this.smokeTex : Texture.WHITE);
      s.anchor.set(0.5);
      this.layerOf(kind).addChild(s);
    }
    s.visible = true;
    if (kind === 0) {
      s.tint = 0xffffff;
      const life = rnd(1.4, 2.6);
      this.bits.push({ sprite: s, x: x + rnd(-3, 3), y: y - 2, vx: rnd(3, 10), vy: -rnd(10, 22), life, max: life, size: rnd(10, 16), kind, phase: rnd(0, 6) });
    } else if (kind === 1) {
      s.tint = Math.random() < 0.5 ? 0x34343a : 0x6e6e76;
      const life = rnd(1.6, 3.2);
      this.bits.push({ sprite: s, x: x + rnd(-5, 5), y: y - 4, vx: rnd(-5, 12), vy: -rnd(14, 34), life, max: life, size: rnd(1.5, 2.6), kind, phase: rnd(0, 6) });
    } else {
      s.tint = Math.random() < 0.5 ? 0xff9a3a : 0xffd070;
      const life = rnd(0.7, 1.5);
      this.bits.push({ sprite: s, x: x + rnd(-4, 4), y: y - 4, vx: rnd(-8, 14), vy: -rnd(26, 52), life, max: life, size: rnd(1.4, 2.2), kind, phase: rnd(0, 6) });
    }
  }

  private tick(): void {
    if (this.dead) return;
    const fires = getFireData();
    const zoom = this.host.getZoom();
    this.root.visible = zoom >= MIN_ZOOM;
    if (!this.root.visible) return;
    const now = performance.now();
    const dt = Math.min(0.1, this.host.frameMs() / 1000);
    const night = skyAtDay(this.host.getDay(), this.sky).night;

    // the burning tiles on screen
    const a = this.host.tileAt(0, 0);
    const b = this.host.tileAt(window.innerWidth, window.innerHeight);
    const x0 = Math.min(a[0], b[0]) - 2;
    const x1 = Math.max(a[0], b[0]) + 2;
    const y0 = Math.min(a[1], b[1]) - 2;
    const y1 = Math.max(a[1], b[1]) + 2;
    const seen: number[] = [];
    for (let i = 0; i + 1 < fires.length && seen.length < MAX_LIGHTS * 2; i += 2) {
      const fx = fires[i];
      const fy = fires[i + 1];
      if (fx >= x0 && fx <= x1 && fy >= y0 && fy <= y1) seen.push(fx, fy);
    }
    const count = seen.length / 2;

    // the light of each fire: it flickers, and at night it is bigger and brighter, lighting the ground round it
    for (let i = 0; i < count; i++) {
      let l = this.lights[i];
      if (!l) {
        l = new Sprite(this.glowTex);
        l.anchor.set(0.5);
        this.lightLayer.addChild(l);
        this.lights[i] = l;
      }
      const fx = seen[i * 2];
      const fy = seen[i * 2 + 1];
      const h = (fx * 73856093) ^ (fy * 19349663);
      const flick = 0.82 + 0.12 * Math.sin(now / 70 + h) + 0.08 * Math.sin(now / 29 + h * 3);
      l.visible = true;
      l.position.set(fx * TILE + 8, fy * TILE + 9);
      const size = (30 + 44 * night) * flick;
      l.scale.set(size / 64);
      l.alpha = Math.min(1, (0.3 + 0.6 * night) * flick);
    }
    for (let i = count; i < this.lights.length; i++) this.lights[i].visible = false;

    // new smoke, ash and embers leave random burning tiles
    if (count > 0) {
      this.owedSmoke += dt * Math.min(26, count * 0.8);
      while (this.owedSmoke >= 1) {
        this.owedSmoke -= 1;
        const i = Math.floor(Math.random() * count);
        this.emit(0, seen[i * 2] * TILE + 8, seen[i * 2 + 1] * TILE + 4);
      }
      this.owedAsh += dt * Math.min(22, count * 0.7);
      while (this.owedAsh >= 1) {
        this.owedAsh -= 1;
        const i = Math.floor(Math.random() * count);
        this.emit(Math.random() < 0.3 ? 2 : 1, seen[i * 2] * TILE + 8, seen[i * 2 + 1] * TILE + 6);
      }
    }

    let keep = 0;
    for (let i = 0; i < this.bits.length; i++) {
      const p = this.bits[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        this.spare[p.kind].push(p.sprite);
        continue;
      }
      const t = p.life / p.max;
      if (p.kind === 0) {
        // smoke rises slower as it goes, drifts with the wind and grows
        p.x += p.vx * dt;
        p.y += p.vy * dt * (0.5 + t * 0.5);
        const grow = 0.5 + (1 - t) * 1.6;
        p.sprite.position.set(p.x, p.y);
        p.sprite.width = p.size * grow;
        p.sprite.height = p.size * grow;
        p.sprite.alpha = 0.5 * Math.min(1, (1 - t) * 6) * t;
      } else {
        // ash and embers sway as they float up
        p.x += (p.vx + Math.sin(now / 300 + p.phase) * 8) * dt;
        p.y += p.vy * dt * (0.4 + t * 0.6);
        p.sprite.position.set(Math.round(p.x), Math.round(p.y));
        p.sprite.width = p.size;
        p.sprite.height = p.size;
        p.sprite.alpha = (p.kind === 2 ? 0.95 : 0.8) * Math.min(1, t * 2.5);
      }
      this.bits[keep++] = p;
    }
    this.bits.length = keep;
  }
}
