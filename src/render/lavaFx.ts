import { Container, Sprite, Texture } from 'pixi.js';
import { TILE, T } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import type { GameRenderer } from './GameRenderer';
import { FireFx } from './fireFx';
import { WindmillFx } from './windmillFx';

// Sparks that fly up from the lava: small glowing specks in yellow and orange that rise, curve over and fade out.
// Twice a second it looks for the lava in view, and every frame a few sparks leave random spots of it (more where there is more lava, up to a cap).
// Nothing here touches the simulation. It shows when you are zoomed in a little, and the number of sparks is capped.
// The smoke, ash and light of fires (fireFx.ts) and the turning sails of the windmills (windmillFx.ts) are made and removed together with it.
const MAX_SPARKS = 140;
const MIN_ZOOM = 0.7;
const MAX_SPOTS = 500;
const SCAN_MS = 500;
const COLORS = [0xffe08a, 0xffb23a, 0xff8a22, 0xff6a14];

interface Spark {
  sprite: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
}

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

export class LavaFx {
  private layer = new Container();
  private host: GameRenderer;
  private tiles: TileArrays;
  private fire: FireFx;
  private mills: WindmillFx;
  private tickFn = (): void => this.tick();
  private sparks: Spark[] = [];
  private spare: Sprite[] = [];
  private spots: number[] = [];
  private nextScan = 0;
  private owed = 0;
  private dead = false;

  constructor(r: GameRenderer, tiles: TileArrays) {
    this.host = r;
    this.tiles = tiles;
    this.fire = new FireFx(r);
    this.mills = new WindmillFx(r, tiles);
    r.addEffects(this.layer);
    r.onFrame(this.tickFn);
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.fire.destroy();
    this.mills.destroy();
    this.host.offFrame(this.tickFn);
    this.host.removeEffects(this.layer);
    this.layer.destroy({ children: true });
  }

  // the lava tiles in view, found again twice a second
  private scan(): void {
    const n = this.tiles.size;
    const a = this.host.tileAt(0, 0);
    const b = this.host.tileAt(window.innerWidth, window.innerHeight);
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0])) - 1);
    const x1 = Math.min(n - 1, Math.ceil(Math.max(a[0], b[0])) + 1);
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1])) - 1);
    const y1 = Math.min(n - 1, Math.ceil(Math.max(a[1], b[1])) + 1);
    const found: number[] = [];
    const type = this.tiles.type;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = y * n + x;
        if (type[idx] === T.LAVA) found.push(idx);
      }
    }
    // with a lot of lava in view keep an even share of it
    if (found.length > MAX_SPOTS) {
      const step = found.length / MAX_SPOTS;
      const kept: number[] = [];
      for (let i = 0; i < MAX_SPOTS; i++) kept.push(found[Math.floor(i * step)]);
      this.spots = kept;
    } else this.spots = found;
  }

  private spawn(): void {
    if (this.sparks.length >= MAX_SPARKS || this.spots.length === 0) return;
    const n = this.tiles.size;
    const idx = this.spots[Math.floor(Math.random() * this.spots.length)];
    let s = this.spare.pop();
    if (!s) {
      s = new Sprite(Texture.WHITE);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      this.layer.addChild(s);
    }
    s.visible = true;
    s.tint = COLORS[Math.floor(Math.random() * COLORS.length)];
    const life = rnd(0.5, 1.2);
    this.sparks.push({ sprite: s, x: (idx % n) * TILE + rnd(1, 15), y: Math.floor(idx / n) * TILE + rnd(1, 15), vx: rnd(-14, 14), vy: -rnd(26, 70), life, max: life, size: rnd(1.4, 2.6) });
  }

  private tick(): void {
    if (this.dead) return;
    const zoom = this.host.getZoom();
    this.layer.visible = zoom >= MIN_ZOOM;
    if (!this.layer.visible) return;
    const now = performance.now();
    const dt = Math.min(0.1, this.host.frameMs() / 1000);
    if (now >= this.nextScan) {
      this.nextScan = now + SCAN_MS;
      this.scan();
    }
    // a spark leaves for every two or three lava tiles in view each second, at most 40 a second
    this.owed += dt * Math.min(40, this.spots.length * 0.4);
    while (this.owed >= 1) {
      this.owed -= 1;
      this.spawn();
    }
    let keep = 0;
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        this.spare.push(p.sprite);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 70 * dt;
      const t = p.life / p.max;
      p.sprite.position.set(Math.round(p.x), Math.round(p.y));
      const size = Math.max(0.8, p.size * (0.5 + t * 0.5));
      p.sprite.width = size;
      p.sprite.height = size;
      p.sprite.alpha = Math.min(1, t * 2.2);
      this.sparks[keep++] = p;
    }
    this.sparks.length = keep;
  }
}
