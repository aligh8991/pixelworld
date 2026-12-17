import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { TILE } from '../shared/constants';
import { hash2 } from './art/color';
import { windTuning } from './windTuning';

// six numbers per cloud, see FromWorker in shared/protocol.ts
const STRIDE = 6;
const KIND_SNOW = 1;
const KIND_HEAT = 2;
// how high a cloud floats over the ground, and how far a raindrop falls, in map pixels
const CLOUD_HEIGHT = 36;
const FALL = 34;
// the share of a drop's fall after which it has landed and shows a splash (every drop makes one)
const LAND = 0.8;
// how far a falling drop leans toward the way the clouds drift
const SLANT = 5;
// how long a lightning bolt is drawn, in ticks (see BOLT_LIFE in sim/fire.ts)
const BOLT_FRAMES = 8;
// how many ticks a meteor falls before it hits (see METEOR_FALL in sim/disaster.ts)
const METEOR_FALL = 8;
// a cloud is drawn with big chunky pixels, six map pixels for each pixel of its picture, like the clouds of WorldBox (a very big cloud has bigger pixels, see CLOUD_MAX_PIXELS)
const CLOUD_PIXEL = 6;
// how wide a cloud is, as a multiple of the radius of the weather it brings: very big, like the clouds of WorldBox
const CLOUD_WIDTH = 16.8;
const CLOUD_MAX_PIXELS = 480;
// A cloud has a fixed set of places where a drop can fall (slots), spread over the whole cloud, so the rain does not jump when you move the map. Only the slots that are on screen
// and fully inside the cloud are drawn. This many slots for every tile of the cloud, and no more than this many for one cloud.
const RAIN_SLOTS_PER_TILE = 0.9;
const RAIN_MAX_SLOTS = 30000;
// the drops on screen are allowed to be this many times the number of the quality preset: a heavy rain
const RAIN_HEAVY = 2;

// the burning tiles (x, y pairs), lightning bolts (x, y, age triples) and meteors and earthquakes (six numbers each) of the latest frame
let fireData = new Int32Array(0);
let boltData = new Float32Array(0);
let effectData = new Float32Array(0);

export function setFireData(fires: Int32Array, bolts: Float32Array, effects: Float32Array): void {
  fireData = fires;
  boltData = bolts;
  effectData = effects;
}

// the burning tiles of the latest frame (x, y pairs), for the smoke, ash and glow of fires (see fireFx.ts)
export function getFireData(): Int32Array {
  return fireData;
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

// a well mixed 32 bit number from two numbers, so that every bit of the result is usable
function hmix(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

interface CloudArt {
  tex: Texture;
  // 1 for every pixel of the picture that is cloud, so the rain can fall only inside the cloud itself
  mask: Uint8Array;
  pw: number;
  ph: number;
  w: number;
  h: number;
}

// One whole cloud as a single picture, like the clouds of WorldBox: a flat base under a top made of many round bumps of different sizes (big ones with small ones between and on them, so the top is full of curves)
// joined into one body, with big chunky pixels and a smooth fill. The fill is white along the top and fades to a soft blue-grey towards the bottom, and every bump is shaded like a ball,
// light on its upper left and darker on its lower right, so the inside has soft details and no outline.
// The shape comes from the number of the cloud, so every cloud has its own shape and keeps it. The renderer tints it (darker for rain) and makes it see-through.
function makeCloud(id: number, pw: number, ph: number): CloudArt {
  let seed = (Math.imul(id + 7, 2654435761) >>> 0) || 1;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const base = ph - 3;
  const n = Math.max(10, Math.min(30, Math.round(pw / 9)));
  const bumps: number[][] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.15 + rnd() * 0.7) / n;
    const mid = 1 - Math.abs(u - 0.5) * 2;
    // a mix of big and small bumps: the small ones sit high on the top of the cloud and give it its curls
    const small = rnd() < 0.45;
    const r = ph * (small ? 0.1 + 0.08 * rnd() : 0.14 + 0.14 * rnd() + 0.16 * mid);
    const lift = small ? 0.9 + 0.5 * mid * rnd() : rnd() < 0.4 ? 0.65 + 0.3 * mid : 0.55;
    bumps.push([pw * (0.07 + 0.86 * u), base - r * lift - (small ? ph * (0.1 + 0.25 * mid) : 0), r]);
  }
  const mask = new Uint8Array(pw * ph);
  const owner = new Int16Array(pw * ph).fill(-1);
  // the shape first: a pixel is cloud inside any bump or inside the wide low ellipse that joins them
  const top = new Int32Array(pw).fill(-1);
  for (let y = 0; y <= base; y++) {
    for (let x = 0; x < pw; x++) {
      let inside = false;
      let bestV = 0;
      for (let b = 0; b < bumps.length; b++) {
        const dx = x - bumps[b][0];
        if (dx > bumps[b][2] || dx < -bumps[b][2]) continue;
        const v = 1 - Math.hypot(dx, y - bumps[b][1]) / bumps[b][2];
        if (v > 0) {
          inside = true;
          if (v > bestV) {
            bestV = v;
            owner[y * pw + x] = b;
          }
        }
      }
      if (!inside) {
        const ex = (x - pw / 2) / (pw * 0.5);
        const ey = (y - (base - ph * 0.17)) / (ph * 0.22);
        inside = ex * ex + ey * ey <= 1;
      }
      if (inside) {
        mask[y * pw + x] = 1;
        if (top[x] < 0) top[x] = y;
      }
    }
  }
  const tex = canvasTexture(pw, ph, (ctx) => {
    const img = ctx.createImageData(pw, ph);
    for (let y = 0; y <= base; y++) {
      for (let x = 0; x < pw; x++) {
        if (mask[y * pw + x] === 0) continue;
        // the depth under the top edge of the cloud, and the height in the picture, decide the base shade; the ball shading of the bump adds the detail
        const depth = (y - top[x]) / (ph * 0.6);
        let t = 1 - Math.min(1, depth) * 0.3 - (y / base) * (y / base) * 0.22;
        const o = owner[y * pw + x];
        if (o >= 0) {
          const b = bumps[o];
          const s = (b[1] - y + (b[0] - x) * 0.45) / b[2];
          t += 0.1 * Math.max(-1, Math.min(1, s));
        }
        const c = mix(0xa6b7d6, 0xffffff, (t - 0.45) / 0.55);
        const i = (y * pw + x) * 4;
        img.data[i] = (c >> 16) & 255;
        img.data[i + 1] = (c >> 8) & 255;
        img.data[i + 2] = c & 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  return { tex, mask, pw, ph, w: pw * CLOUD_PIXEL, h: ph * CLOUD_PIXEL };
}

// is the spot (u and v from 0 to 1 across the picture) a pixel of the cloud?
function inCloud(art: CloudArt, u: number, v: number): boolean {
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
  return art.mask[Math.floor(v * art.ph) * art.pw + Math.floor(u * art.pw)] === 1;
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

// One frame of a flame, three of them swaying one way and the other: a red outline, an orange body and a yellow core, narrow at the tip.
function flameTexture(frame: number): Texture {
  return canvasTexture(12, 16, (ctx) => {
    const lean = [-1, 0, 1][frame];
    for (let y = 0; y < 16; y++) {
      const t = y / 15;
      const hw = Math.max(1, Math.round(0.5 + t * 5));
      const sway = Math.round(lean * (1 - t) * 2);
      ctx.fillStyle = '#d83a22';
      ctx.fillRect(6 - hw + sway, y, hw * 2, 1);
      if (y >= 4) {
        const h2 = Math.max(1, hw - 1);
        ctx.fillStyle = '#ff8c2a';
        ctx.fillRect(6 - h2 + sway, y, h2 * 2, 1);
      }
      if (y >= 8) {
        const h3 = Math.max(1, hw - 2);
        ctx.fillStyle = '#ffe27a';
        ctx.fillRect(6 - h3 + sway, y, h3 * 2, 1);
      }
    }
  });
}

// Weather made of one big see-through cloud, like the clouds of WorldBox, with the shadow of the cloud on the ground in the same shape. A rain cloud is a darker blue-grey the thicker it is.
// Rain falls completely inside the cloud: the cloud has fixed slots for drops, and a slot is drawn only when it is on screen and its whole fall, from the spot down to where it splashes,
// is on pixels that are really cloud. The rain is heavy (up to twice the drops of the quality preset), all of it on screen, and drawn in front of the cloud. Snow falls the same way as drifting flakes.
// A heat wave has no cloud: a glowing patch of ground, a sun above it and shimmer rising from the ground.
// Fire, lightning, meteors and earthquakes are drawn here too: flickering flames (the smoke, ash and light of fires are in fireFx.ts), a flash and a jagged bolt for every lightning strike,
// a falling fireball with a shock ring and smoke, and cracking ground with dust and a shaking screen (the shaking can be switched off in the settings).
export class WeatherFx {
  private root: Container;
  private clouds = new Map<number, CloudArt>();
  private flameTex: Texture[];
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
  private frontLayer = new Container();
  private fireLayer = new Container();
  private boltGfx = new Graphics();
  private fxGfx = new Graphics();
  // when each meteor or earthquake last moved on to a new tick, so that its drawing moves smoothly between ticks
  private ages = new Map<string, { age: number; t: number }>();
  private glows: Sprite[] = [];
  private shadows: Sprite[] = [];
  private fronts: Sprite[] = [];
  private drops: Sprite[] = [];
  private splashes: Sprite[] = [];
  private flames: Sprite[] = [];

  constructor(layer: Container) {
    this.root = layer;
    this.flameTex = [0, 1, 2].map((f) => flameTexture(f));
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
    this.dropTex = canvasTexture(1, 6, (ctx) => {
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = 'rgba(190,218,255,' + (0.25 + i * 0.15) + ')';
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
    layer.addChild(this.fireLayer);
    layer.addChild(this.frontLayer);
    layer.addChild(this.splashLayer);
    layer.addChild(this.dropLayer);
    layer.addChild(this.fxGfx);
    layer.addChild(this.boltGfx);
  }

  // a sprite of a pool, made when it is first needed. Its anchor is set every time, because one pool is used for different pictures.
  private take(pool: Sprite[], layer: Container, i: number, anchorY: number): Sprite {
    let s = pool[i];
    if (!s) {
      s = new Sprite(this.dropTex);
      layer.addChild(s);
      pool[i] = s;
    }
    s.anchor.set(0.5, anchorY);
    s.visible = true;
    s.tint = 0xffffff;
    return s;
  }

  // the part of the map on screen, in map pixels, with a little room round it (the layer of the map is the parent of this layer)
  private viewRect(): number[] {
    const p = this.root.parent;
    if (!p) return [-1e9, -1e9, 1e9, 1e9];
    const s = p.scale.x || 1;
    const x0 = -p.position.x / s;
    const y0 = -p.position.y / s;
    return [x0 - 40, y0 - 40, x0 + window.innerWidth / s + 40, y0 + window.innerHeight / s + 40];
  }

  // the picture of a cloud, made once when the cloud first shows, from the size it has then
  private cloudArt(id: number, width: number): CloudArt {
    let art = this.clouds.get(id);
    if (!art) {
      const pw = Math.max(24, Math.min(CLOUD_MAX_PIXELS, Math.round(width / CLOUD_PIXEL)));
      const ph = Math.max(12, Math.round(pw * 0.42));
      art = makeCloud(id, pw, ph);
      this.clouds.set(id, art);
    }
    return art;
  }

  // Flames on every burning tile. Each one flickers: it changes picture at its own pace, its height and width wobble a little and its brightness jumps about.
  // The light, smoke and ash of the fire are in fireFx.ts.
  private updateFire(now: number, cap: number): void {
    const n = Math.min(Math.floor(fireData.length / 2), cap);
    for (let i = 0; i < n; i++) {
      const x = fireData[i * 2];
      const y = fireData[i * 2 + 1];
      const h = hash2(x * 5 + 3, y * 7 + 1) >>> 0;
      const f = this.take(this.flames, this.fireLayer, i, 1);
      f.texture = this.flameTex[(Math.floor(now / (80 + (h & 63))) + h) % 3];
      f.position.set(x * TILE + 4 + (h & 7), y * TILE + 15);
      const wob = Math.sin(now / 60 + h) * 0.5 + Math.sin(now / 27 + h * 3) * 0.5;
      f.scale.set(0.95 + 0.08 * Math.sin(now / 90 + h * 2), 0.9 + 0.22 * wob);
      f.alpha = 0.88 + 0.12 * wob;
    }
    for (let i = n; i < this.flames.length; i++) this.flames[i].visible = false;
  }

  // a flash on the ground and a jagged bolt falling from the sky, fading over a few frames
  private updateBolts(): void {
    const g = this.boltGfx;
    g.clear();
    for (let i = 0; i + 2 < boltData.length; i += 3) {
      const bx = boltData[i] * TILE;
      const by = boltData[i + 1] * TILE;
      const fade = Math.max(0, 1 - boltData[i + 2] / BOLT_FRAMES);
      if (fade <= 0) continue;
      const top = by - 150;
      const segs = 9;
      const pts: number[] = [];
      for (let s = 0; s <= segs; s++) {
        const jag = s === 0 || s === segs ? 0 : (((hash2(Math.floor(boltData[i] * 7) + s, Math.floor(boltData[i + 1] * 7) + s * 3) >>> 0) & 15) - 7.5) * 1.6;
        pts.push(bx + jag, top + ((by - top) * s) / segs);
      }
      g.circle(bx, by, 44).fill({ color: 0xfff6c8, alpha: 0.3 * fade });
      const widths = [6, 2];
      const colors = [0xfff0a0, 0xffffff];
      const alphas = [0.5, 1];
      for (let p = 0; p < 2; p++) {
        g.moveTo(pts[0], pts[1]);
        for (let k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]);
        g.stroke({ width: widths[p], color: colors[p], alpha: alphas[p] * fade });
      }
    }
  }

  // One crack in the ground: a jagged line from the middle outwards, with a soft wide edge under a dark narrow core. seed makes each crack different but the same every frame.
  private crack(g: Graphics, x0: number, y0: number, ang: number, len: number, segs: number, seed: number, width: number, fade: number): void {
    const pts: number[] = [x0, y0];
    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const j = (((hash2(seed + s * 31, seed * 7 + s) >>> 0) & 15) - 7.5) * 0.7 * (0.4 + t);
      pts.push(x0 + Math.cos(ang) * len * t + Math.cos(ang + 1.57) * j, y0 + Math.sin(ang) * len * t * 0.7 + Math.sin(ang + 1.57) * j * 0.7);
    }
    for (let p = 0; p < 2; p++) {
      g.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]);
      if (p === 0) g.stroke({ width: width + 2, color: 0x5a4128, alpha: 0.35 * fade });
      else g.stroke({ width, color: 0x140b06, alpha: 0.95 * fade });
    }
  }

  // meteors fall as a fireball with a trail and burst into a flash, a shock ring and smoke; earthquakes split the ground with cracks that grow, branch and fade, raise dust, and shake the screen
  private updateEffects(now: number): void {
    const g = this.fxGfx;
    g.clear();
    let shake = 0;
    const seen = new Set<string>();
    for (let i = 0; i + 5 < effectData.length; i += 6) {
      const kind = effectData[i];
      const ex = effectData[i + 1];
      const ey = effectData[i + 2];
      const er = effectData[i + 3];
      const age = effectData[i + 4];
      const life = effectData[i + 5];
      const key = kind + ':' + ex + ':' + ey + ':' + life;
      seen.add(key);
      let rec = this.ages.get(key);
      if (!rec || rec.age !== age) {
        rec = { age, t: now };
        this.ages.set(key, rec);
      }
      const a = age + Math.min(0.99, (now - rec.t) / 100);
      const px = ex * TILE;
      const py = ey * TILE;
      const rp = er * TILE;
      if (kind === 0) {
        if (a < METEOR_FALL) {
          const p = a / METEOR_FALL;
          for (let s = 6; s >= 1; s--) {
            const tp = Math.max(0, p - s * 0.04);
            g.circle(px + 100 * (1 - tp), py - 240 * (1 - tp), 7 - s * 0.8).fill({ color: 0xff8c2a, alpha: 0.5 - s * 0.06 });
          }
          const hx = px + 100 * (1 - p);
          const hy = py - 240 * (1 - p);
          g.circle(hx, hy, 12).fill({ color: 0xff6a1a, alpha: 0.35 });
          g.circle(hx, hy, 7).fill({ color: 0xffb040, alpha: 0.95 });
          g.circle(hx, hy, 3.5).fill({ color: 0xffffff });
          g.circle(px, py, rp).stroke({ width: 1, color: 0xff5030, alpha: 0.35 * p });
        } else {
          const q = Math.min(1, (a - METEOR_FALL) / (life - METEOR_FALL));
          g.circle(px, py, rp * 0.9 * (1 - q)).fill({ color: 0xfff2c0, alpha: 0.6 * (1 - q) * (1 - q) });
          g.circle(px, py, rp * (0.5 + 1.5 * q)).stroke({ width: 1 + 4 * (1 - q), color: 0xffd58a, alpha: 0.8 * (1 - q) });
          for (let k = 0; k < 5; k++) {
            const sx = px + Math.sin(k * 2.1) * rp * 0.5;
            const sy = py - q * 70 - k * 6;
            g.circle(sx, sy, 8 + q * 16 + k).fill({ color: 0x4a4a52, alpha: 0.45 * (1 - q) });
          }
          shake = Math.max(shake, 0.8 * (1 - q) * (1 - q));
        }
      } else {
        const q = a / life;
        const fade = 1 - Math.max(0, (q - 0.7) / 0.3);
        const grow = Math.min(1, a / 12);
        const sx = Math.floor(ex);
        const sy = Math.floor(ey);
        // a ring of cracks round the middle: each runs out jagged, and two short branches split off it
        const cracks = 14;
        for (let k = 0; k < cracks; k++) {
          const hh = hash2(sx * 3 + k * 17, sy * 3 + k * 5) >>> 0;
          const ang = (k * Math.PI * 2) / cracks + ((hh & 255) / 255 - 0.5) * 0.45;
          const len = rp * (0.45 + 0.55 * (((hh >>> 8) & 255) / 255)) * grow;
          this.crack(g, px, py, ang, len, 9, sx * 13 + k * 101 + sy, 3, fade);
          for (let b = 0; b < 2; b++) {
            const t = b === 0 ? 0.38 : 0.62;
            const bx = px + Math.cos(ang) * len * t;
            const by = py + Math.sin(ang) * len * t * 0.7;
            const side = ((hh >>> (16 + b)) & 1) === 0 ? -1 : 1;
            this.crack(g, bx, by, ang + side * (0.6 + 0.3 * b), len * 0.32, 4, sx * 17 + k * 53 + b * 7 + sy, 2, fade);
          }
        }
        for (let k = 0; k < 12; k++) {
          const hh = hash2(k * 13 + Math.floor(ex), k * 7 + Math.floor(ey)) >>> 0;
          const dx = ((hh & 255) / 255 - 0.5) * 2 * rp * 0.8;
          const dy = (((hh >>> 8) & 255) / 255 - 0.5) * 2 * rp * 0.5;
          const rise = (now / 900 + k * 0.13) % 1;
          g.circle(px + dx, py + dy - rise * 14, 4 + rise * 5).fill({ color: 0xb59a72, alpha: 0.28 * (1 - rise) * fade });
        }
        shake = Math.max(shake, fade);
      }
    }
    for (const k of Array.from(this.ages.keys())) if (!seen.has(k)) this.ages.delete(k);
    // the whole screen shakes: the stage is the container of the map, which the camera never moves. The setting for screen shaking can switch it off.
    const stage = this.root.parent ? this.root.parent.parent : null;
    if (stage) {
      if (shake > 0 && windTuning.shake) stage.position.set(Math.sin(now / 21) * 3 * shake, Math.cos(now / 27) * 3 * shake);
      else if (stage.position.x !== 0 || stage.position.y !== 0) stage.position.set(0, 0);
    }
  }

  update(c: Float32Array, now: number, maxDrops: number): void {
    const n = Math.floor(c.length / STRIDE);
    const perCloud = n > 0 ? Math.floor(maxDrops / n) : 0;
    const dropCap = Math.max(200, maxDrops * RAIN_HEAVY);
    const view = this.viewRect();
    let gl = 0;
    let fs = 0;
    let ss = 0;
    let ds = 0;
    let ps = 0;
    const alive = new Set<number>();
    for (let k = 0; k < n; k++) {
      const cx = c[k * STRIDE] * TILE;
      const cy = c[k * STRIDE + 1] * TILE;
      const r = c[k * STRIDE + 2] * TILE;
      const thick = c[k * STRIDE + 3];
      const id = Math.floor(c[k * STRIDE + 4]);
      const kind = Math.round(c[k * STRIDE + 5]);
      if (thick <= 0) continue;
      // a young or fading cloud covers less ground
      const spread = 0.55 + 0.45 * Math.min(1, thick * 1.4);

      if (kind === KIND_HEAT) {
        const alpha = 0.5 + 0.5 * Math.min(1, thick * 1.2);
        const dc = Math.min(perCloud, Math.floor((r / TILE) * (r / TILE) * 0.66 * thick));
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
      alive.add(id);
      // one big cloud: its picture is made once and grows and shrinks smoothly with the cloud; rain clouds are darker, and more solid, the thicker they are
      const width = CLOUD_WIDTH * r * spread;
      const art = this.cloudArt(id, width);
      const scale = width / art.w;
      const tint = snow ? mix(0xffffff, 0xe3e9f6, thick * 0.6) : mix(0xffffff, 0x7a879f, Math.min(1, thick) * 0.95);
      const alpha = snow ? 0.45 + 0.1 * Math.min(1, thick) : 0.55 + 0.2 * Math.min(1, thick);
      const bob = Math.round(Math.sin(now / 1400 + id * 2));
      const bodyH = art.h * scale;
      const bodyW = art.w * scale;
      // where the picture of the cloud is on the map: its bottom edge in the middle, so the top left corner is at (left, topY)
      const left = cx - bodyW / 2;
      const topY = cy - CLOUD_HEIGHT + bob - bodyH;

      // the shadow of the cloud on the ground is its own shape, dark blue and see-through, right under the cloud
      const shadow = this.take(this.shadows, this.shadowLayer, ss++, 1);
      shadow.texture = art.tex;
      shadow.scale.set(scale);
      shadow.position.set(cx + 6, cy + 6);
      shadow.tint = 0x18284e;
      shadow.alpha = 0.22 * Math.min(1, thick * 1.2);

      const body = this.take(this.fronts, this.frontLayer, fs++, 1);
      body.texture = art.tex;
      body.scale.set(scale);
      body.position.set(cx, cy - CLOUD_HEIGHT + bob);
      body.tint = tint;
      body.alpha = alpha;

      // The rain and snow: the cloud has a fixed set of slots for drops. A slot is skipped when it is off screen, and when any part of its fall (the tail above it, the end of the fall,
      // and a little to each side) is not on a pixel of the cloud, so nothing falls outside the shape of the cloud. A young or fading cloud lets fewer slots rain.
      const slots = Math.min(RAIN_MAX_SLOTS, Math.floor(((bodyW * bodyH * 0.66) / (TILE * TILE)) * RAIN_SLOTS_PER_TILE));
      const fallV = (FALL + 4) / bodyH;
      const tailV = 7 / bodyH;
      const sideU = (SLANT + 3) / bodyW;
      const active = Math.min(1, thick * 1.2);
      for (let j = 0; j < slots; j++) {
        if (ds >= dropCap || ps >= dropCap) break;
        const h = hmix(id * 7919 + j, 17);
        const u = (h & 0xffff) / 65536;
        const v = (h >>> 16) / 65536;
        const gx = left + u * bodyW;
        const gyTop = topY + v * bodyH;
        if (gx < view[0] || gx > view[2] || gyTop + FALL < view[1] || gyTop > view[3]) continue;
        const h2 = hmix(j, id + 3);
        if ((h2 & 255) / 255 >= active) continue;
        if (!(inCloud(art, u, v - tailV) && inCloud(art, u, v) && inCloud(art, u, v + fallV) && inCloud(art, u + sideU, v + fallV) && inCloud(art, u - sideU, v + fallV) && inCloud(art, u + sideU, v) && inCloud(art, u - sideU, v))) continue;
        const hp = (h2 >>> 8) & 255;
        const gy = gyTop + FALL;
        if (snow) {
          // flakes fall slowly and sway from side to side
          const phase = (now / 2400 + hp / 255) % 1;
          const d = this.take(this.drops, this.dropLayer, ds++, 1);
          d.texture = this.flakeTex;
          d.scale.set(1);
          d.position.set(gx + Math.sin(phase * 9 + j) * 3 + 3 * (1 - phase), gy - FALL * (1 - phase));
          d.alpha = (0.55 + 0.35 * thick) * Math.min(1, phase * 4) * Math.min(1, (1 - phase) * 8);
          continue;
        }
        const phase = (now / 460 + hp / 255) % 1;
        if (phase < LAND) {
          const fall = phase / LAND;
          const d = this.take(this.drops, this.dropLayer, ds++, 1);
          d.texture = this.dropTex;
          d.scale.set(1);
          d.position.set(gx + SLANT * fall - SLANT * 0.5, gy - FALL * (1 - fall));
          d.alpha = (0.5 + 0.45 * thick) * Math.min(1, fall * 4);
        } else {
          // every drop splashes where it lands, a small ring that spreads and fades
          const age = (phase - LAND) / (1 - LAND);
          const sp = this.take(this.splashes, this.splashLayer, ps++, 0.5);
          sp.texture = this.splashTex;
          sp.position.set(gx + SLANT * 0.5, gy);
          sp.scale.set(0.6 + age * 0.7);
          sp.alpha = (1 - age) * 0.65 * Math.min(1, thick * 1.2);
        }
      }
    }
    // a cloud that is gone gives its picture back
    this.clouds.forEach((art, id) => {
      if (alive.has(id)) return;
      art.tex.destroy(true);
      this.clouds.delete(id);
    });
    for (let i = gl; i < this.glows.length; i++) this.glows[i].visible = false;
    for (let i = fs; i < this.fronts.length; i++) this.fronts[i].visible = false;
    for (let i = ss; i < this.shadows.length; i++) this.shadows[i].visible = false;
    for (let i = ds; i < this.drops.length; i++) this.drops[i].visible = false;
    for (let i = ps; i < this.splashes.length; i++) this.splashes[i].visible = false;

    this.updateFire(now, Math.max(100, maxDrops));
    this.updateBolts();
    this.updateEffects(now);
    // the map hides this layer when there are no clouds; fire, lightning and the big disasters need it shown
    if (fireData.length > 0 || boltData.length > 0 || effectData.length > 0) this.root.visible = true;
  }
}
