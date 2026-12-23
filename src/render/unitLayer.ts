import { Container, Sprite, Texture, Rectangle } from 'pixi.js';
import { TILE, MAX_UNITS, BUB } from '../shared/constants';
import { isPerson, isAnimal, isBoat, isPredator, domainOf, DOMAIN } from '../shared/creatures';
import type { UnitFrame } from '../shared/protocol';
import { unitKey, ROLE } from '../shared/look';
import { getBubbleCanvas } from './sprites';
import { getRankCanvas } from './rankMarks';
import { UnitAtlas } from './unitAtlas';
import { UNIT_CELL_W, UNIT_CELL_H, NEUTRAL_COLOR } from './art/units';
import { posedUnitImage } from './art/poses';
import { shipImg, kingdomHex, SHIP_W, SHIP_H, SHIP_AX, SHIP_AY } from './art/ships';
import { SHIP_FX_STRIDE } from './waterFx';
import { SWING_MS, swingKindOf, swingPhase } from './swing';
import { takeDeath } from './deathMarks';
import { windTuning } from './windTuning';

// art pixels walked per walking frame, so feet do not slide
const STRIDE = 6;
// work bubbles show from this zoom (see GameRenderer)
const NEAR_ZOOM = 1.6;
// the first part of a swing, in which the one who is hit flashes red
const FLASH_MS = 90;
// a new unit (a birth, a spawn, or the first frame of a world) fades in over this long
const FADE_IN_MS = 400;
// someone who dies falls over and fades away in this long
const FALL_MS = 450;
const MAX_GHOSTS = 40;
// the picture of an animal with its head moved (see animal in art/units.ts)
const HEAD_FRAME = 4;
// a pose has two pictures (the frames 4 and 5, see art/poses.ts) that take turns this often
const POSE_MS = 260;
// the two pictures of a fish (the tail) and of a bird (the wings) take turns this often
const SWIM_MS = 300;
const FLAP_MS = 130;
// the bits of the flags of a unit that mark a ruler and a mayor (see UnitFrame)
const FLAG_RULER = 16;
const FLAG_MAYOR = 32;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// someone who has just left the map and might have died: what they looked like and where they stood
interface Leaver {
  x: number;
  y: number;
  tex: Texture;
  dir: number;
  at: number;
}

interface Ghost {
  sprite: Sprite;
  x: number;
  y: number;
  dir: number;
  tex: Texture;
  start: number;
}

// Everything that moves on the map: people, animals and ships, and the work bubbles above them. It keeps the last two positions of every unit
// and draws the units between them, so they glide instead of jumping from frame to frame.
// People walk with a cycle that advances with the distance walked, and bob up a pixel on every step; standing still they bob gently now and then; at work they swing their tool and sink a pixel with the blow;
// in a fight they swing it much faster, lunge at the enemy, and shake and flash red as the blow lands. New units fade in. Someone who dies falls over where they stood and fades away
// (the blood and the body that stay behind are drawn by combatFx.ts). The gentle bob and the falling are left out on the low quality setting.
// A person with a pose (resting, praying, talking, fishing, hunting, forging, drowning, burning, frozen, stunned: the role of the unit, see ROLE) is drawn in the pose, in two pictures that take turns;
// a burning person who walks keeps the walking frames. Animals that walk use the same cycle. Standing still, a grazing animal lowers its head now and then, and a predator lifts its head, for a moment (not on the low quality setting).
// A fish and a bird have two pictures that take turns all the time, moving or not (a tail that swishes, wings that beat), and a bird beats its wings a little faster and rises a pixel with each beat.
// Ships rock a little on the water, each at its own pace, besides the flapping of the sail they already had (not on the low quality setting).
// What a person carries and wears (the gear byte of the frame) is part of the picture, so every kind of outfit is drawn once and kept in the atlas.
// A ruler has a gold crown over the head and a mayor a green badge (see rankMarks.ts), drawn with the unit, so they show as far out as the people do.
export class UnitLayer {
  // what the water effects need to know about every ship in view this frame (see SHIP_FX_STRIDE in waterFx.ts)
  shipFx: number[] = [];
  shipFxN = 0;
  private atlas: UnitAtlas;
  private atlasTex: Texture;
  private unitTex = new Map<number, Texture>();
  private atlasResets = 0;
  private shipAtlas: UnitAtlas;
  private shipAtlasTex: Texture;
  private shipTex = new Map<number, Texture>();
  private shipResets = 0;
  private bubbleTex: Record<number, Texture> = {};
  private markTex: Record<number, Texture> = {};
  private unitSprites: Sprite[] = [];
  private bubbleSprites: Sprite[] = [];
  private markSprites: Sprite[] = [];
  private walkAcc = new Float32Array(MAX_UNITS);
  private lastRX = new Float32Array(MAX_UNITS);
  private lastRY = new Float32Array(MAX_UNITS);
  private frame: UnitFrame | null = null;
  private curX = new Float32Array(MAX_UNITS);
  private curY = new Float32Array(MAX_UNITS);
  private prevX = new Float32Array(MAX_UNITS);
  private prevY = new Float32Array(MAX_UNITS);
  private seen = new Uint8Array(MAX_UNITS);
  // when each unit first appeared, to fade it in
  private born = new Float64Array(MAX_UNITS);
  // how every unit was last drawn, so that one who leaves the map can be shown falling
  private lastTex: (Texture | null)[] = new Array(MAX_UNITS).fill(null);
  private lastDir = new Int8Array(MAX_UNITS);
  private lastDrawX = new Float32Array(MAX_UNITS);
  private lastDrawY = new Float32Array(MAX_UNITS);
  private lastDrawAt = new Float64Array(MAX_UNITS);
  private leavers: Leaver[] = [];
  private ghosts: Ghost[] = [];
  private ghostPool: Sprite[] = [];
  private frameTime = 0;
  private frameGap = 60;

  constructor(private unitLayer: Container, private bubbleLayer: Container) {
    this.atlas = new UnitAtlas(1536, UNIT_CELL_W, UNIT_CELL_H);
    this.atlasTex = Texture.from(this.atlas.canvas);
    this.atlasTex.source.scaleMode = 'nearest';
    this.shipAtlas = new UnitAtlas(1024, SHIP_W, SHIP_H);
    this.shipAtlasTex = Texture.from(this.shipAtlas.canvas);
    this.shipAtlasTex.source.scaleMode = 'nearest';
    for (let code = 1; code <= 6; code++) {
      const t = Texture.from(getBubbleCanvas(code));
      t.source.scaleMode = 'nearest';
      this.bubbleTex[code] = t;
    }
    for (let kind = 1; kind <= 2; kind++) {
      const t = Texture.from(getRankCanvas(kind));
      t.source.scaleMode = 'nearest';
      this.markTex[kind] = t;
    }
  }

  // the units of the latest simulation frame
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
        this.born[id] = now;
      }
      this.curX[id] = f.x[k];
      this.curY[id] = f.y[k];
      seenNow[id] = 1;
    }
    // whoever was drawn a moment ago and is gone from this frame might have died: remember how they looked, the screen decides when the death is reported
    const old = this.frame;
    if (old && windTuning.quality !== 'low') {
      for (let k = 0; k < old.n; k++) {
        const id = old.id[k];
        const tex = this.lastTex[id];
        if (seenNow[id] === 1 || !tex) continue;
        this.lastTex[id] = null;
        if (now - this.lastDrawAt[id] > 400 || this.leavers.length >= MAX_GHOSTS) continue;
        this.leavers.push({ x: this.lastDrawX[id], y: this.lastDrawY[id], tex, dir: this.lastDir[id], at: now });
      }
    }
    this.seen = seenNow;
    this.frame = f;
  }

  private unitTexture(kind: number, sex: number, stage: number, role: number, look: number, color: number, frame: number, gear: number): Texture {
    const atlas = this.atlas;
    if (atlas.resets !== this.atlasResets) {
      this.atlasResets = atlas.resets;
      this.unitTex.clear();
    }
    const key = unitKey(kind, sex, stage, role, look, color, frame, gear);
    let tex = this.unitTex.get(key);
    if (!tex) {
      const cell = atlas.get(key, () => posedUnitImage({ kind, sex, stage, role, look, color, frame, gear }));
      if (atlas.resets !== this.atlasResets) {
        this.atlasResets = atlas.resets;
        this.unitTex.clear();
      }
      tex = new Texture({ source: this.atlasTex.source, frame: new Rectangle(cell.x, cell.y, UNIT_CELL_W, UNIT_CELL_H) });
      this.unitTex.set(key, tex);
    }
    return tex;
  }

  private shipTexture(kind: number, race: number, color: number, heading: number, frame: number): Texture {
    const atlas = this.shipAtlas;
    if (atlas.resets !== this.shipResets) {
      this.shipResets = atlas.resets;
      this.shipTex.clear();
    }
    const key = ((((kind * 4 + race) * 9 + color) * 3 + heading) * 2 + frame) >>> 0;
    let tex = this.shipTex.get(key);
    if (!tex) {
      const cell = atlas.get(key, () => shipImg(kind, race, heading, frame, kingdomHex(color)));
      if (atlas.resets !== this.shipResets) {
        this.shipResets = atlas.resets;
        this.shipTex.clear();
      }
      tex = new Texture({ source: this.shipAtlasTex.source, frame: new Rectangle(cell.x, cell.y, SHIP_W, SHIP_H) });
      this.shipTex.set(key, tex);
    }
    return tex;
  }

  // a leaver that really died (a death was reported next to the spot they left) starts to fall; the others are given a short while for the report to arrive, then forgotten
  private resolveLeavers(now: number): void {
    if (this.leavers.length === 0) return;
    const keep: Leaver[] = [];
    for (const l of this.leavers) {
      if (now - l.at > 600) continue;
      if (takeDeath(l.x, l.y, 24) && this.ghosts.length < MAX_GHOSTS) {
        let s = this.ghostPool.pop();
        if (!s) {
          s = new Sprite();
          s.anchor.set(0.5, 1);
          this.unitLayer.addChild(s);
        }
        s.visible = true;
        this.ghosts.push({ sprite: s, x: l.x, y: l.y, dir: l.dir, tex: l.tex, start: now });
      } else {
        keep.push(l);
      }
    }
    this.leavers = keep;
  }

  // the falling: the body tips over on its feet toward the way it faced, fast at first, and fades out after the first half
  private updateGhosts(now: number): void {
    let keep = 0;
    for (let i = 0; i < this.ghosts.length; i++) {
      const g = this.ghosts[i];
      const p = (now - g.start) / FALL_MS;
      if (p >= 1) {
        g.sprite.visible = false;
        this.ghostPool.push(g.sprite);
        continue;
      }
      const fall = Math.pow(Math.min(1, p * 2.2), 0.7);
      g.sprite.texture = g.tex;
      g.sprite.position.set(g.x, g.y + 2 + fall * 2);
      g.sprite.rotation = g.dir * fall * 1.45;
      g.sprite.scale.x = 1;
      g.sprite.tint = 0xdcd0d0;
      g.sprite.alpha = 1 - Math.max(0, (p - 0.45) / 0.55);
      this.ghosts[keep++] = g;
    }
    this.ghosts.length = keep;
  }

  // draws every unit in view; kmeta holds the colour and race of every kingdom
  update(vx0: number, vy0: number, vx1: number, vy1: number, now: number, zoom: number, kmeta: Int8Array): void {
    const f = this.frame;
    const t = Math.max(0, Math.min(1, (now - this.frameTime) / this.frameGap));
    let shown = 0;
    let bshown = 0;
    let mshown = 0;
    this.shipFxN = 0;
    // units fade in with the middle stage, work bubbles with the near stage
    const unitAlpha = clamp01((zoom - 0.46) / 0.12);
    const bubbleAlpha = clamp01((zoom - (NEAR_ZOOM - 0.1)) / 0.2);
    this.unitLayer.alpha = unitAlpha;
    this.bubbleLayer.alpha = bubbleAlpha;
    const showUnits = unitAlpha > 0;
    const showBubbles = bubbleAlpha > 0;
    const fancy = windTuning.quality !== 'low';
    this.resolveLeavers(now);
    if (f && showUnits) {
      for (let k = 0; k < f.n; k++) {
        const id = f.id[k];
        const x = (this.prevX[id] + (this.curX[id] - this.prevX[id]) * t) * TILE;
        const y = (this.prevY[id] + (this.curY[id] - this.prevY[id]) * t) * TILE;
        if (x < vx0 - 30 || x > vx1 + 30 || y < vy0 - 30 || y > vy1 + 40) continue;
        let s = this.unitSprites[shown];
        if (!s) {
          s = new Sprite();
          this.unitLayer.addChild(s);
          this.unitSprites[shown] = s;
        }
        const kind = f.kind[k];
        const kg = f.kingdom[k];
        const flags = f.flags[k];
        if (isBoat(kind)) {
          // ships: kingdom color on the sail, race style from the kingdom, heading from the way they are moving
          const meta = kg >= 0 ? kg * 2 : -1;
          const shipColor = meta >= 0 ? kmeta[meta] % 8 : NEUTRAL_COLOR;
          const race = meta >= 0 ? kmeta[meta + 1] & 3 : 0;
          const dx = this.curX[id] - this.prevX[id];
          const dy = this.curY[id] - this.prevY[id];
          const heading = Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(dy) > 0.01 ? (dy < 0 ? 1 : 2) : 0;
          const shipFrame = (Math.floor(now / 320) + id) & 1;
          const flip = heading === 0 && flags & 1 ? 1 : 0;
          // a ship rocks on the swell: up a pixel and down again, slowly, every ship at its own pace
          const rock = fancy ? Math.round(Math.sin(now / 520 + id * 1.9)) : 0;
          s.texture = this.shipTexture(kind, race, shipColor, heading, shipFrame);
          s.anchor.set(SHIP_AX / SHIP_W, SHIP_AY / SHIP_H);
          s.scale.x = flip ? -1 : 1;
          s.tint = 0xffffff;
          s.alpha = 1;
          s.position.set(x, y + rock);
          s.rotation = 0;
          s.visible = true;
          shown++;
          const o = this.shipFxN * SHIP_FX_STRIDE;
          this.shipFx[o] = x;
          this.shipFx[o + 1] = y;
          this.shipFx[o + 2] = dx;
          this.shipFx[o + 3] = dy;
          this.shipFx[o + 4] = flip;
          this.shipFx[o + 5] = kind;
          this.shipFx[o + 6] = race;
          this.shipFx[o + 7] = shipColor;
          this.shipFx[o + 8] = heading;
          this.shipFx[o + 9] = shipFrame;
          this.shipFxN++;
          continue;
        }
        s.anchor.set(0.5, 1);
        const person = isPerson(kind);
        const domain = domainOf(kind);
        const color = person && kg >= 0 ? kmeta[kg * 2] % 8 : NEUTRAL_COLOR;
        const bub = f.bubble[k];
        const role = f.role[k];
        const dir = flags & 1 ? -1 : 1;
        // frames 0-3 walk (the cycle advances with distance walked), 4-5 are the work swing, or the two pictures of a pose
        let frame = 0;
        let lunge = 0;
        // small moves of a pixel or so that bring the frames to life: a step bobs up, a blow at work sinks, a hit shakes
        let lift = 0;
        let shake = 0;
        let tint = 0xffffff;
        const phase = (Math.floor(now / POSE_MS) + id) & 1;
        if (role >= ROLE.REST && role !== ROLE.BURN) {
          frame = 4 + phase;
        } else if (bub === BUB.FIGHT) {
          // a fight: people swing their tool or weapon fast (raised, then struck), everyone leans into the blow, and a flash of red comes with each one
          const type = swingKindOf(kind, role === ROLE.SOLDIER);
          const period = SWING_MS[type];
          const swing = swingPhase(now, id, period);
          if (person) frame = 4 + (swing < period / 2 ? 0 : 1);
          lunge = Math.round(Math.sin((swing / period) * Math.PI) * 2) * dir;
          if (swing < FLASH_MS) {
            tint = 0xffb4b4;
            shake = (Math.floor(now / 30) + id) & 1 ? 1 : -1;
          }
        } else if (flags & 4) {
          frame = 4 + ((Math.floor(now / 260) + id) & 1);
          if (frame === 5) lift = 1;
        } else if (isAnimal(kind) && domain !== DOMAIN.LAND) {
          // a fish and a bird have two pictures that take turns, whether they move or not
          frame = (Math.floor(now / (domain === DOMAIN.AIR ? FLAP_MS : SWIM_MS)) + id) & 1;
          if (domain === DOMAIN.AIR && frame === 1) lift = -1;
        } else if (flags & 2) {
          const d = Math.min(12, Math.hypot(x - this.lastRX[id], y - this.lastRY[id]));
          this.walkAcc[id] += d;
          frame = Math.floor(this.walkAcc[id] / STRIDE) & 3;
          if (frame & 1) lift = -1;
        } else if (fancy && isAnimal(kind)) {
          // an animal standing still: a grazing one lowers its head a quarter of the time, a predator lifts its head one time in eight, each out of step with the others
          const slot = (Math.floor(now / 700) + id * 5) & 7;
          if (isPredator(kind) ? slot === 0 : slot <= 1) frame = HEAD_FRAME;
        } else if (fancy && ((Math.floor(now / 520) + id * 3) & 7) === 0) {
          // standing still: a gentle bob, a pixel up, now and then, and never at the same time as the neighbours
          lift = -1;
        }
        // a burning person who stands still has flames that flicker on the two pictures of a pose
        if (role === ROLE.BURN && frame < 4 && !(flags & 2)) frame = 4 + phase;
        this.lastRX[id] = x;
        this.lastRY[id] = y;
        s.texture = this.unitTexture(kind, f.sex[k], f.stage[k], role, f.look[k], color, frame, f.gear ? f.gear[k] : 0);
        s.tint = tint;
        const age = now - this.born[id];
        s.alpha = age < FADE_IN_MS ? clamp01(age / FADE_IN_MS) : 1;
        s.visible = true;
        s.position.set(x + lunge + shake, y + 2 + lift);
        s.scale.x = dir;
        s.rotation = 0;
        // remember how this one looked, in case they die
        this.lastTex[id] = s.texture;
        this.lastDir[id] = dir;
        this.lastDrawX[id] = x;
        this.lastDrawY[id] = y;
        this.lastDrawAt[id] = now;
        shown++;
        // the crown of a ruler and the badge of a mayor, over the head
        const rank = flags & FLAG_RULER ? 1 : flags & FLAG_MAYOR ? 2 : 0;
        if (rank > 0 && person) {
          let m = this.markSprites[mshown];
          if (!m) {
            m = new Sprite();
            m.anchor.set(0.5, 1);
            this.unitLayer.addChild(m);
            this.markSprites[mshown] = m;
          }
          m.texture = this.markTex[rank];
          m.alpha = s.alpha;
          m.visible = true;
          m.position.set(x + lunge + shake, y - (f.stage[k] === 0 ? 9 : 13) + lift);
          mshown++;
        }
        if (showBubbles && bub > 0) {
          let b = this.bubbleSprites[bshown];
          if (!b) {
            b = new Sprite();
            b.anchor.set(0.2, 1);
            this.bubbleLayer.addChild(b);
            this.bubbleSprites[bshown] = b;
          }
          b.texture = this.bubbleTex[bub];
          b.visible = true;
          b.position.set(x, y - (f.stage[k] === 0 ? 9 : 14));
          bshown++;
        }
      }
    }
    for (let i = shown; i < this.unitSprites.length; i++) this.unitSprites[i].visible = false;
    for (let i = bshown; i < this.bubbleSprites.length; i++) this.bubbleSprites[i].visible = false;
    for (let i = mshown; i < this.markSprites.length; i++) this.markSprites[i].visible = false;
    this.updateGhosts(now);
    if (this.atlas.added) {
      this.atlas.added = false;
      this.atlasTex.source.update();
    }
    if (this.shipAtlas.added) {
      this.shipAtlas.added = false;
      this.shipAtlasTex.source.update();
    }
  }
}
