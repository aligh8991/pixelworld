import { Container, Sprite, Texture } from 'pixi.js';
import { TILE } from '../shared/constants';
import { hash2 } from './art/color';

// six numbers per cloud, see FromWorker in shared/protocol.ts
const STRIDE = 6;
const KIND_SNOW = 1;
const KIND_HEAT = 2;
// how high a cloud floats over the ground, and how far a raindrop falls, in map pixels
const CLOUD_HEIGHT = 36;
const FALL = 26;
// the share of a drop's fall after which it has landed and shows a splash
const LAND = 0.88;
// how far a falling drop leans toward the way the clouds drift
const SLANT = 5;

// the sizes and seeds of the cloud puffs: small ones for the edges of a cloud, big ones for its middle
const PUFFS: number[][] = [
  [24, 15, 1],
  [24, 15, 2],
  [36, 22, 3],
  [36, 22, 4],
  [52, 30, 5],
  [64, 38, 6],
  [92, 54, 7],
  [124, 70, 8],
];

// the puff whose width is closest to this one
function pickPuff(width: number): number {
  let best = 0;
  for (let i = 1; i < PUFFS.length; i++) if (Math.abs(PUFFS[i][0] - width) < Math.abs(PUFFS[best][0] - width)) best = i;
  return best;
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

function hexRgb(hex: number): number[] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function mix(a: number, b: number, t: number): number {
  const x = hexRgb(a);
  const y = hexRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return (Math.round(x[0] + (y[0] - x[0]) * k) << 16) | (Math.round(x[1] + (y[1] - x[1]) * k) << 8) | Math.round(x[2] + (y[2] - x[2]) * k);
}

// One puff of cloud drawn pixel by pixel: a few round bumps on top of a flat base, lit from the top left, with a darker underside.
function puffTexture(w: number, h: number, seed: number): Texture {
  const base = h - 3;
  const bumps: number[][] = [];
  const n = w >= 92 ? 7 : w >= 52 ? 5 : w >= 36 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const r = h * (0.32 + 0.2 * (((seed * 7 + i * 13) % 5) / 4));
    const cx = w * (0.2 + (0.6 * i) / (n - 1));
    bumps.push([cx, base - r * 0.85, r]);
  }
  const inside = (x: number, y: number): number => {
    if (y > base) return -1;
    let best = -1;
    let bestD = 9;
    for (let i = 0; i < bumps.length; i++) {
      const d = Math.hypot(x - bumps[i][0], y - bumps[i][1]) / bumps[i][2];
      if (d <= 1 && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) return best;
    // a wide low ellipse fills in the body between the bumps
    const ex = (x - w / 2) / (w * 0.46);
    const ey = (y - (base - h * 0.14)) / (h * 0.2);
    return ex * ex + ey * ey <= 1 ? 0 : -1;
  };
  return canvasTexture(w, h, (ctx) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = inside(x, y);
        if (o < 0) continue;
        const b = bumps[o];
        const s = ((b[1] - y) + (b[0] - x) * 0.5) / b[2];
        let c = s > 0.35 ? 0xf6f8fd : s > -0.1 ? 0xdde3f1 : s > -0.55 ? 0xbcc5da : 0x9aa6c2;
        if (y > base - 3) c = 0x8794b2;
        const edge = inside(x - 1, y) < 0 || inside(x + 1, y) < 0 || inside(x, y - 1) < 0 || inside(x, y + 1) < 0;
        if (edge) c = s > 0.35 && inside(x, y - 1) < 0 ? 0xd2daec : mix(c, 0x6a7694, 0.55);
        const i = (y * w + x) * 4;
        img.data[i] = (c >> 16) & 255;
        img.data[i + 1] = (c >> 8) & 255;
        img.data[i + 2] = c & 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
}

// A little pixel sun for the heat wave.
function sunTexture(): Texture {
  return canvasTexture(16, 16, (ctx) => {
    ctx.fillStyle = '#ff9a2e';
    for (const [x, y] of [[7, 0], [7, 14], [0, 7], [14, 7], [2, 2], [12, 2], [2, 12], [12, 12]]) ctx.fillRect(x, y, 2, 2);
    ctx.fillStyle = '#ffcf3a';
    ctx.fillRect(4, 3, 8, 10);
    ctx.fillRect(3, 4, 10, 8);
    ctx.fillStyle = '#fff0a0';
    ctx.fillRect(5, 4, 5, 4);
    ctx.fillRect(4, 5, 7, 2);
  });
}

// Weather made of several separate small clouds with sky between them, each a pixel-art puff with smaller puffs at its sides and a soft shadow under it.
// Rain falls from each cloud as slanted drops that splash where they land, snow as drifting flakes.
// A heat wave has no cloud: a glowing patch of ground, a sun above it and shimmer rising from the ground.
export class WeatherFx {
  private puffTex: Texture[];
  private shadowTex: Texture;
  private glowTex: Texture;
  private sunTex: Texture;
  private dropTex: Texture;
  private flakeTex: Texture;
  private sparkTex: Texture;
  private splashTex: Texture;
  private glowLayer = new Container();
  private shadowLayer = new Container();
  private dropLayer = new Container();
  private splashLayer = new Container();
  private backLayer = new Container();
  private frontLayer = new Container();
  private glows: Sprite[] = [];
  private shadows: Sprite[] = [];
  private backs: Sprite[] = [];
  private fronts: Sprite[] = [];
  private drops: Sprite[] = [];
  private splashes: Sprite[] = [];

  constructor(layer: Container) {
    this.puffTex = PUFFS.map((p) => puffTexture(p[0], p[1], p[2]));
    this.shadowTex = canvasTexture(64, 32, (ctx) => {
      const g = ctx.createRadialGradient(32, 16, 0, 32, 16, 32);
      g.addColorStop(0, 'rgba(20,28,50,0.9)');
      g.addColorStop(0.55, 'rgba(20,28,50,0.5)');
      g.addColorStop(1, 'rgba(20,28,50,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.scale(1, 0.5);
      ctx.fillRect(0, 0, 64, 64);
      ctx.restore();
    });
    this.glowTex = canvasTexture(64, 32, (ctx) => {
      const g = ctx.createRadialGradient(32, 16, 0, 32, 16, 32);
      g.addColorStop(0, 'rgba(255,190,80,0.8)');
      g.addColorStop(0.5, 'rgba(255,150,50,0.4)');
      g.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.scale(1, 0.5);
      ctx.fillRect(0, 0, 64, 64);
      ctx.restore();
    });
    this.sunTex = sunTexture();
    this.dropTex = canvasTexture(1, 5, (ctx) => {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(176,208,255,' + (0.25 + i * 0.19) + ')';
        ctx.fillRect(0, i, 1, 1);
      }
    });
    this.flakeTex = canvasTexture(2, 2, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 2, 2);
    });
    this.sparkTex = canvasTexture(2, 2, (ctx) => {
      ctx.fillStyle = '#ffe9a0';
      ctx.fillRect(0, 0, 2, 2);
    });
    this.splashTex = canvasTexture(7, 3, (ctx) => {
      ctx.fillStyle = '#d4e6ff';
      ctx.fillRect(2, 0, 3, 1);
      ctx.fillRect(0, 1, 1, 1);
      ctx.fillRect(6, 1, 1, 1);
      ctx.fillRect(2, 2, 3, 1);
    });
    // the glow of a heat wave adds its light to the ground under it
    this.glowLayer.blendMode = 'add';
    layer.addChild(this.glowLayer);
    layer.addChild(this.shadowLayer);
    layer.addChild(this.splashLayer);
    layer.addChild(this.dropLayer);
    layer.addChild(this.backLayer);
    layer.addChild(this.frontLayer);
  }

  private take(pool: Sprite[], layer: Container, i: number, anchorY: number): Sprite {
    let s = pool[i];
    if (!s) {
      s = new Sprite(this.dropTex);
      s.anchor.set(0.5, anchorY);
      layer.addChild(s);
      pool[i] = s;
    }
    s.visible = true;
    s.tint = 0xffffff;
    return s;
  }

  update(c: Float32Array, now: number, maxDrops: number): void {
    const n = Math.floor(c.length / STRIDE);
    const perCloud = n > 0 ? Math.floor(maxDrops / n) : 0;
    let gl = 0;
    let bs = 0;
    let fs = 0;
    let ss = 0;
    let ds = 0;
    let ps = 0;
    for (let k = 0; k < n; k++) {
      const cx = c[k * STRIDE] * TILE;
      const cy = c[k * STRIDE + 1] * TILE;
      const r = c[k * STRIDE + 2] * TILE;
      const thick = c[k * STRIDE + 3];
      const id = Math.floor(c[k * STRIDE + 4]);
      const kind = Math.round(c[k * STRIDE + 5]);
      if (thick <= 0) continue;
      // a young or fading cloud covers less ground and is lighter
      const spread = 0.55 + 0.45 * Math.min(1, thick * 1.4);
      const alpha = 0.5 + 0.5 * Math.min(1, thick * 1.2);
      const want = Math.floor((r / TILE) * (r / TILE) * 1.2 * thick);
      const dc = Math.min(perCloud, want);

      if (kind === KIND_HEAT) {
        const g = this.take(this.glows, this.glowLayer, gl++, 0.5);
        g.texture = this.glowTex;
        g.position.set(cx, cy);
        g.scale.set((r * 2.1 * spread) / 64, (r * 1.7 * spread) / 32);
        g.alpha = (0.5 + 0.1 * Math.sin(now / 700 + id)) * thick;
        const sun = this.take(this.fronts, this.frontLayer, fs++, 0.5);
        sun.texture = this.sunTex;
        sun.position.set(cx, cy - 58 - r * 0.15 + Math.round(Math.sin(now / 900 + id)));
        sun.scale.set(r > 300 ? 4 : r > 200 ? 3 : 2);
        sun.alpha = alpha;
        for (let j = 0; j < dc; j++) {
          const h = hash2(id * 31 + j, j * 3 + 7) >>> 0;
          const ox = ((h & 255) / 255 - 0.5) * 2 * r * 0.8 * spread;
          const oy = (((h >>> 8) & 255) / 255 - 0.5) * 2 * r * 0.45 * spread;
          const phase = (now / 1700 + ((h >>> 16) & 255) / 255) % 1;
          const sp = this.take(this.splashes, this.splashLayer, ps++, 0.5);
          sp.texture = this.sparkTex;
          sp.scale.set(1);
          sp.position.set(cx + ox + Math.sin(phase * 7 + j) * 2, cy + oy - phase * 24);
          sp.alpha = Math.sin(phase * Math.PI) * 0.75 * thick;
        }
        continue;
      }

      const snow = kind === KIND_SNOW;
      const frontTint = snow ? mix(0xffffff, 0xe3e9f6, thick * 0.6) : mix(0xffffff, 0xc4cce0, thick * 0.7);
      const backTint = snow ? mix(0xeaf0fb, 0xb4c0da, thick) : mix(0xdde3f0, 0x8995b2, thick);

      // The weather is a grid of separate small clouds, each in its own cell, jittered inside it, with a few cells left empty.
      const mi = pickPuff(Math.max(52, Math.min(124, r * 0.28)));
      const mw = PUFFS[mi][0];
      const mh = PUFFS[mi][1];
      const sideTex = this.puffTex[Math.max(0, mi - 3)];
      const backTex = this.puffTex[Math.max(0, mi - 1)];
      const areaW = 1.6 * r * spread;
      const areaH = 0.7 * r * spread;
      const cols = Math.max(1, Math.floor(areaW / (mw * 1.7)));
      const rows = Math.max(1, Math.floor(areaH / (mh * 1.5)));
      const cellW = areaW / cols;
      const cellH = areaH / rows;
      const gxs: number[] = [];
      const gys: number[] = [];
      for (let jj = 0; jj < rows; jj++) {
        for (let ii = 0; ii < cols; ii++) {
          const h = hash2(id * 41 + ii * 7, jj * 13 + id) >>> 0;
          if (gxs.length > 0 && cols * rows > 2 && h % 100 < 14) continue;
          gxs.push(cx - areaW / 2 + (ii + 0.5) * cellW + (((h >>> 8) & 255) / 255 - 0.5) * cellW * 0.3);
          gys.push(cy - areaH / 2 + (jj + 0.5) * cellH + (((h >>> 16) & 255) / 255 - 0.5) * cellH * 0.3);
        }
      }
      const m = gxs.length;
      for (let q = 0; q < m; q++) {
        const gx = gxs[q];
        const gy = gys[q];
        const baseY = gy - CLOUD_HEIGHT;
        const bob = Math.round(Math.sin(now / 1200 + id * 2 + q * 1.9));

        const shadow = this.take(this.shadows, this.shadowLayer, ss++, 0.5);
        shadow.texture = this.shadowTex;
        shadow.position.set(gx + 4, gy + 6);
        shadow.scale.set((mw * 1.6) / 64, (mw * 0.8) / 32);
        shadow.alpha = 0.3 * thick;

        const back = this.take(this.backs, this.backLayer, bs++, 1);
        back.texture = backTex;
        back.position.set(gx - mw * 0.12, baseY - mh * 0.35 + bob);
        back.tint = backTint;
        back.alpha = alpha;

        const main = this.take(this.fronts, this.frontLayer, fs++, 1);
        main.texture = this.puffTex[mi];
        main.scale.set(1);
        main.position.set(gx, baseY + bob);
        main.tint = frontTint;
        main.alpha = alpha;

        for (let side = 0; side < 2; side++) {
          const flank = this.take(this.fronts, this.frontLayer, fs++, 1);
          flank.texture = sideTex;
          flank.scale.set(1);
          flank.position.set(gx + (side === 0 ? -1 : 1) * mw * 0.38, baseY + 3 + side + bob);
          flank.tint = frontTint;
          flank.alpha = alpha;
        }
      }

      // the rain and snow fall under the small clouds, not in the gaps between them
      for (let j = 0; j < dc; j++) {
        const h = hash2(id * 29 + j, j * 5 + 11) >>> 0;
        const q = j % m;
        const gx = gxs[q] + ((h & 255) / 255 - 0.5) * mw * 1.1;
        const gy = gys[q] + (((h >>> 8) & 255) / 255 - 0.5) * mh * 1.2 + 8;
        if (snow) {
          // flakes fall slowly and sway from side to side
          const phase = (now / 2400 + ((h >>> 16) & 255) / 255) % 1;
          const d = this.take(this.drops, this.dropLayer, ds++, 1);
          d.texture = this.flakeTex;
          d.scale.set(1);
          d.position.set(gx + Math.sin(phase * 9 + j) * 3 + 3 * (1 - phase), gy - FALL * 1.3 * (1 - phase));
          d.alpha = (0.55 + 0.35 * thick) * Math.min(1, phase * 4) * Math.min(1, (1 - phase) * 8);
          continue;
        }
        const phase = (now / 520 + ((h >>> 16) & 255) / 255) % 1;
        if (phase < LAND) {
          const fall = phase / LAND;
          const d = this.take(this.drops, this.dropLayer, ds++, 1);
          d.texture = this.dropTex;
          d.scale.set(1);
          d.position.set(gx + SLANT * (1 - fall), gy - FALL * (1 - fall));
          d.alpha = (0.4 + 0.45 * thick) * Math.min(1, fall * 4);
        } else if (j % 2 === 0) {
          const age = (phase - LAND) / (1 - LAND);
          const sp = this.take(this.splashes, this.splashLayer, ps++, 0.5);
          sp.texture = this.splashTex;
          sp.position.set(gx, gy);
          sp.scale.set(0.6 + age * 0.6);
          sp.alpha = (1 - age) * 0.6 * thick;
        }
      }
    }
    for (let i = gl; i < this.glows.length; i++) this.glows[i].visible = false;
    for (let i = bs; i < this.backs.length; i++) this.backs[i].visible = false;
    for (let i = fs; i < this.fronts.length; i++) this.fronts[i].visible = false;
    for (let i = ss; i < this.shadows.length; i++) this.shadows[i].visible = false;
    for (let i = ds; i < this.drops.length; i++) this.drops[i].visible = false;
    for (let i = ps; i < this.splashes.length; i++) this.splashes[i].visible = false;
  }
}
