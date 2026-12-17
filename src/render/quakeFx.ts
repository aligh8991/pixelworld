import { Container, Graphics } from 'pixi.js';
import { T, B } from '../shared/constants';
import type { TileArrays } from '../shared/protocol';
import { getEffectData } from './weatherFx';
import type { GameRenderer } from './GameRenderer';

// The cracks an earthquake leaves in the ground, like the ones in WorldBox. They are part of the map: they lie on the ground, under the trees, the people and the weather,
// they move and zoom with the map, and they stay after the earthquake is over and close up again after a few minutes. They are not saved with the world.
// When an earthquake starts, a star of jagged cracks is worked out for it, run out from its middle with branches. The same earthquake always gets the same cracks.
// A crack stops where the ground is sea or lava or has a building on it. The cracks grow outward over the first half of the earthquake.
const MIN_ZOOM = 0.4;
const STEP = 9;
// how long a scar lasts, and how long of that is spent fading out, in milliseconds
const SCAR_MS = 240000;
const FADE_MS = 30000;
const MAX_SCARS = 12;

interface Scar {
  // every crack of the scar: x and y pairs in map pixels
  lines: number[][];
  growth: number;
  born: number;
  ended: boolean;
  key: string;
}

export class QuakeFx {
  private layer = new Container();
  private gfx = new Graphics();
  private host: GameRenderer;
  private tiles: TileArrays;
  private tickFn = (): void => this.tick();
  private scars: Scar[] = [];
  private active = new Map<string, Scar>();
  private lastDraw = 0;
  private drawnSegs = -1;
  private dead = false;
  private serial = 0;

  constructor(r: GameRenderer, tiles: TileArrays) {
    this.host = r;
    this.tiles = tiles;
    this.layer.addChild(this.gfx);
    r.addEffects(this.layer);
    // the cracks lie on the ground: move the layer down to just above the land, below the plants, flags, trees and people
    const p = this.layer.parent;
    if (p) p.addChildAt(this.layer, Math.min(4, p.children.length - 1));
    r.onFrame(this.tickFn);
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.host.offFrame(this.tickFn);
    this.host.removeEffects(this.layer);
    this.layer.destroy({ children: true });
  }

  // can a crack run over this spot: land, no lava and no building
  private open(x: number, y: number): boolean {
    const n = this.tiles.size;
    const tx = Math.floor(x / 16);
    const ty = Math.floor(y / 16);
    if (tx < 0 || ty < 0 || tx >= n || ty >= n) return false;
    const idx = ty * n + tx;
    const t = this.tiles.type[idx];
    return t > T.OCEAN && t !== T.LAVA && this.tiles.bld[idx] === B.NONE;
  }

  // one crack: a jagged line that wanders outward from (x, y), snapped to whole pixels. Now and then a shorter crack splits off it.
  private walk(lines: number[][], rnd: () => number, x: number, y: number, ang: number, len: number, depth: number): void {
    const pts: number[] = [Math.round(x), Math.round(y)];
    let cx = x;
    let cy = y;
    let a = ang;
    const steps = Math.floor(len / STEP);
    for (let s = 0; s < steps; s++) {
      a += (rnd() - 0.5) * 0.9;
      const nx = cx + Math.cos(a) * STEP;
      const ny = cy + Math.sin(a) * STEP;
      if (!this.open(nx, ny)) break;
      pts.push(Math.round(nx), Math.round(ny));
      cx = nx;
      cy = ny;
      if (depth < 2 && s >= 2 && rnd() < 0.2) this.walk(lines, rnd, cx, cy, a + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.5), len * 0.4, depth + 1);
    }
    if (pts.length >= 4) lines.push(pts);
  }

  private build(px: number, py: number, rp: number, seedKey: number): number[][] {
    let seed = (Math.imul(seedKey | 0, 2654435761) >>> 0) || 1;
    const rnd = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const lines: number[][] = [];
    const n = Math.min(18, 10 + Math.round(rp / 40));
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      this.walk(lines, rnd, px, py, ang, rp * (0.5 + 0.5 * rnd()), 0);
    }
    return lines;
  }

  private tick(): void {
    if (this.dead) return;
    const now = performance.now();
    const data = getEffectData();
    const seen = new Set<string>();
    for (let i = 0; i + 5 < data.length; i += 6) {
      if (data[i] !== 1) continue;
      const ex = data[i + 1];
      const ey = data[i + 2];
      const er = data[i + 3];
      const age = data[i + 4];
      const life = data[i + 5];
      const key = ex + ':' + ey + ':' + life;
      seen.add(key);
      let scar = this.active.get(key);
      if (!scar) {
        this.serial++;
        scar = { lines: this.build(ex * 16, ey * 16, er * 16, Math.floor(ex * 7) * 131 + Math.floor(ey * 7) * 17 + this.serial), growth: 0, born: now, ended: false, key };
        this.active.set(key, scar);
        this.scars.push(scar);
        if (this.scars.length > MAX_SCARS) this.scars.shift();
      }
      scar.growth = Math.min(1, age / (life * 0.5));
    }
    // an earthquake that is over leaves its cracks, fully grown, which start fading after a while
    this.active.forEach((scar, key) => {
      if (seen.has(key)) return;
      scar.growth = 1;
      scar.ended = true;
      scar.born = now;
      this.active.delete(key);
    });
    // scars that have faded away are dropped
    this.scars = this.scars.filter((s) => !(s.ended && now - s.born > SCAR_MS));

    const zoom = this.host.getZoom();
    this.layer.visible = zoom >= MIN_ZOOM && this.scars.length > 0;
    if (!this.layer.visible) return;
    // the cracks fade in with the land layer when you zoom in
    this.layer.alpha = Math.max(0, Math.min(1, (zoom - 0.4) / 0.18));

    // redraw when something grew or is fading (not more than ten times a second)
    let sum = 0;
    let fading = false;
    for (const s of this.scars) {
      for (const l of s.lines) sum += Math.ceil((l.length / 2 - 1) * s.growth);
      if (s.ended && now - s.born > SCAR_MS - FADE_MS) fading = true;
    }
    if (sum === this.drawnSegs && !fading) return;
    if (now - this.lastDraw < 100) return;
    this.lastDraw = now;
    this.drawnSegs = sum;
    const g = this.gfx;
    g.clear();
    for (const s of this.scars) {
      const fade = s.ended ? Math.max(0, Math.min(1, (SCAR_MS - (now - s.born)) / FADE_MS)) : 1;
      for (const l of s.lines) {
        const segs = Math.ceil((l.length / 2 - 1) * s.growth);
        if (segs < 1) continue;
        for (let p = 0; p < 2; p++) {
          g.moveTo(l[0], l[1]);
          for (let k = 1; k <= segs; k++) g.lineTo(l[k * 2], l[k * 2 + 1]);
          // a soft brown edge under a dark core
          if (p === 0) g.stroke({ width: 4, color: 0x4a3520, alpha: 0.3 * fade });
          else g.stroke({ width: 2, color: 0x120a05, alpha: 0.95 * fade });
        }
      }
    }
  }
}
