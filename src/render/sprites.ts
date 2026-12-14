import { T, B, TILE, KINGDOM_COLORS } from '../shared/constants';
import { PixelGrid, seeded, hash2 } from './pixel';
import { OUTLINE, TERRAIN_COLORS, SKIN, HAIR, NEUTRAL_CLOTH, shade } from './palette';
import { humanoidRows, SHEEP_ROWS, SHEEP_ROWS_B, WOLF_ROWS, WOLF_ROWS_B, BEAR_ROWS, HOUSE_ROWS, CENTER_ROWS, ICON_ROWS, bubbleRows, UNIT_W, UNIT_H, BUBBLE_W, BUBBLE_H } from './spriteData';

type Canvas = HTMLCanvasElement;

const WALL_LIKE = [0, 0, 0, 0, 1, 1, 1, 1, 0];
export function wallMask(n: number, e: number, s: number, w: number): number {
  return (WALL_LIKE[n] ? 1 : 0) | (WALL_LIKE[e] ? 2 : 0) | (WALL_LIKE[s] ? 4 : 0) | (WALL_LIKE[w] ? 8 : 0);
}

export const UNIT_COLORS = 9;
const ATLAS_COLS = 18;

export interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class SpriteBank {
  private cache: Record<string, Canvas> = {};
  atlas: Canvas | null = null;
  atlasRects: Record<string, AtlasRect> = {};

  private memo(key: string, make: () => Canvas): Canvas {
    let c = this.cache[key];
    if (!c) {
      c = make();
      this.cache[key] = c;
    }
    return c;
  }

  terrain(type: number, variant: number): Canvas {
    return this.memo('t' + type + '_' + variant, () => makeTerrain(type, variant));
  }

  tree(variant: number, pine: boolean): Canvas {
    return this.memo('tree' + variant + (pine ? 'p' : ''), () => makeTree(variant, pine));
  }

  rock(variant: number, iron: boolean): Canvas {
    return this.memo('rock' + variant + (iron ? 'i' : ''), () => makeRock(variant, iron));
  }

  fertile(variant: number, hops: boolean): Canvas {
    return this.memo('fert' + variant + (hops ? 'h' : ''), () => makeFertile(variant, hops));
  }

  building(b: number, bvar: number, color: number, race: number, mask: number): Canvas {
    const key = 'b' + b + '_' + bvar + '_' + color + '_' + race + '_' + mask;
    return this.memo(key, () => makeBuilding(b, bvar, color, race, mask));
  }

  keepSheet(color: number): Canvas {
    return this.memo('keep' + color, () => makeKeep(color));
  }

  unit(kind: number, color: number, frame: number): Canvas {
    return this.memo('u' + kind + '_' + color + '_' + frame, () => makeUnit(kind, color, frame));
  }

  bubble(code: number): Canvas {
    return this.memo('bub' + code, () => makeBubble(code));
  }

  buildAtlas(): void {
    if (this.atlas) return;
    const cells = 7 * UNIT_COLORS * 2;
    const rows = Math.ceil(cells / ATLAS_COLS) + 1;
    const c = document.createElement('canvas');
    c.width = ATLAS_COLS * UNIT_W;
    c.height = rows * UNIT_H;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    let i = 0;
    for (let kind = 0; kind < 7; kind++) {
      for (let col = 0; col < UNIT_COLORS; col++) {
        for (let f = 0; f < 2; f++) {
          const x = (i % ATLAS_COLS) * UNIT_W;
          const y = Math.floor(i / ATLAS_COLS) * UNIT_H;
          ctx.drawImage(this.unit(kind, col, f), x, y);
          this.atlasRects['u' + kind + '_' + col + '_' + f] = { x, y, w: UNIT_W, h: UNIT_H };
          i++;
        }
      }
    }
    const by = (rows - 1) * UNIT_H;
    for (let code = 1; code <= 6; code++) {
      const x = (code - 1) * BUBBLE_W;
      ctx.drawImage(this.bubble(code), x, by);
      this.atlasRects['bub' + code] = { x, y: by, w: BUBBLE_W, h: BUBBLE_H };
    }
    this.atlas = c;
  }
}

let bank: SpriteBank | null = null;
export function getBank(): SpriteBank {
  if (!bank) bank = new SpriteBank();
  return bank;
}

function newGrid(): PixelGrid {
  return new PixelGrid(TILE, TILE);
}

function makeTerrain(type: number, variant: number): Canvas {
  const g = newGrid();
  const rnd = seeded(type * 131 + variant * 17 + 5);
  const col = TERRAIN_COLORS[type];
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const r = rnd();
      g.set(x, y, r < 0.12 ? col[1] : r < 0.22 ? col[2] : col[0]);
    }
  }
  const dot = (x: number, y: number, c: string): void => g.set(x, y, c);
  if (type === T.GRASS || type === T.FOREST) {
    const dark = col[2];
    const light = col[1];
    for (let k = 0; k < 3; k++) {
      const x = 1 + Math.floor(rnd() * 10);
      const y = 2 + Math.floor(rnd() * 9);
      dot(x, y, dark);
      dot(x - 1, y - 1, dark);
      dot(x + 1, y - 1, dark);
      dot(x, y - 1, light);
    }
    if (type === T.GRASS && rnd() < 0.35) dot(Math.floor(rnd() * 12), Math.floor(rnd() * 12), ['#fff3b0', '#f7a6c6', '#ffffff'][Math.floor(rnd() * 3)]);
  } else if (type === T.DEEP || type === T.OCEAN) {
    for (let k = 0; k < 2; k++) {
      const x = Math.floor(rnd() * 8);
      const y = 1 + Math.floor(rnd() * 10);
      g.rect(x, y, 3, 1, col[1]);
    }
  } else if (type === T.SAND) {
    for (let k = 0; k < 4; k++) dot(Math.floor(rnd() * 12), Math.floor(rnd() * 12), col[2]);
  } else if (type === T.HILLS) {
    for (let k = 0; k < 2; k++) {
      const x = 1 + Math.floor(rnd() * 6);
      const y = 3 + Math.floor(rnd() * 6);
      g.rect(x + 1, y, 3, 1, col[1]);
      g.set(x, y + 1, col[1]);
      g.set(x + 4, y + 1, col[2]);
      g.rect(x + 1, y + 1, 3, 1, col[0]);
      g.rect(x, y + 2, 5, 1, col[2]);
    }
  } else if (type === T.MOUNTAIN) {
    const ox = Math.floor(rnd() * 3) - 1;
    for (let y = 1; y < 11; y++) {
      const half = Math.floor((y - 1) * 0.55) + 1;
      for (let x = 6 + ox - half; x <= 5 + ox + half; x++) {
        const lit = x < 6 + ox;
        g.set(x, y, lit ? '#aaa5b0' : '#6c6674');
        if (y < 4 && lit) g.set(x, y, '#e8e6ee');
      }
    }
    g.innerOutline(OUTLINE, false);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (!g.get(x, y)) g.set(x, y, col[rnd() < 0.8 ? 0 : 2]);
  } else if (type === T.SNOW) {
    for (let k = 0; k < 3; k++) dot(Math.floor(rnd() * 12), Math.floor(rnd() * 12), '#b9cbe6');
  } else if (type === T.SWAMP) {
    for (let k = 0; k < 2; k++) {
      const x = Math.floor(rnd() * 8);
      const y = 1 + Math.floor(rnd() * 9);
      g.rect(x, y, 3, 2, '#4f8f8a');
      g.rect(x + 1, y, 1, 1, '#79b8ad');
    }
    dot(Math.floor(rnd() * 12), Math.floor(rnd() * 12), '#2f4a2a');
  } else if (type === T.LAVA) {
    for (let k = 0; k < 3; k++) {
      const x = Math.floor(rnd() * 9);
      const y = Math.floor(rnd() * 10);
      g.rect(x, y, 3, 2, col[1]);
    }
    for (let k = 0; k < 4; k++) dot(Math.floor(rnd() * 12), Math.floor(rnd() * 12), '#5b2a2a');
  }
  return g.toCanvas();
}

function makeTree(variant: number, pine: boolean): Canvas {
  const g = newGrid();
  const rnd = seeded(900 + variant * 31 + (pine ? 7 : 0));
  if (pine) {
    for (let y = 0; y < 10; y++) {
      const half = Math.min(5, 1 + Math.floor(y * 0.55));
      for (let x = 6 - half; x < 6 + half; x++) g.set(x, y + 1, x < 6 ? '#3f8a58' : '#2c6a45');
      if (y % 3 === 0) g.set(6 - half, y + 1, '#d9ecf0');
    }
    g.rect(5, 10, 2, 2, '#7a5128');
    g.innerOutline(OUTLINE, false);
    return g.toCanvas();
  }
  const phase = rnd() * 6;
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 12; x++) {
      const dx = x - 5.5;
      const dy = y - 4.6;
      const ang = Math.atan2(dy, dx);
      const r = 4.6 + 0.7 * Math.sin(ang * 3 + phase) + 0.4 * Math.sin(ang * 5 + phase * 2);
      if (Math.hypot(dx, dy * 1.05) >= r) continue;
      const light = -(dx * 0.55 + dy * 0.85) / r;
      let c = '#4f9d3a';
      if (light > 0.35) c = '#7bc650';
      else if (light < -0.3) c = '#2f7233';
      if (rnd() < 0.09) c = light > 0 ? '#3f8a35' : '#255f2c';
      g.set(x, y, c);
    }
  }
  g.rect(5, 9, 2, 3, '#7a5128');
  g.set(5, 9, '#9a6a38');
  g.innerOutline(OUTLINE, false);
  return g.toCanvas();
}

function makeRock(variant: number, iron: boolean): Canvas {
  const g = newGrid();
  const rnd = seeded(1500 + variant * 13 + (iron ? 3 : 0));
  const cx = 5.5;
  const cy = 7;
  for (let y = 3; y < 11; y++) {
    for (let x = 1; x < 11; x++) {
      const dx = (x - cx) / 4.6;
      const dy = (y - cy) / 3.6;
      if (dx * dx + dy * dy > 1 + (rnd() - 0.5) * 0.25) continue;
      const light = -(dx * 0.5 + dy * 0.9);
      g.set(x, y, light > 0.3 ? '#c4c0cc' : light < -0.2 ? '#6c6674' : '#908b9a');
    }
  }
  if (iron) for (let k = 0; k < 5; k++) g.set(3 + Math.floor(rnd() * 6), 5 + Math.floor(rnd() * 5), '#d98a3a');
  g.innerOutline(OUTLINE, false);
  return g.toCanvas();
}

function makeFertile(variant: number, hops: boolean): Canvas {
  const g = newGrid();
  const rnd = seeded(2100 + variant * 11 + (hops ? 1 : 0));
  if (hops) {
    g.rect(6, 2, 1, 9, '#7a5128');
    for (let y = 3; y < 10; y += 2) {
      g.set(5, y, '#5fae3c');
      g.set(7, y + 1, '#5fae3c');
      g.set(5, y + 1, '#b6d95a');
      g.set(7, y, '#b6d95a');
    }
    return g.toCanvas();
  }
  for (let k = 0; k < 5; k++) {
    const x = 1 + Math.floor(rnd() * 10);
    const y = 3 + Math.floor(rnd() * 7);
    g.rect(x, y, 1, 3, '#d4a52f');
    g.set(x, y - 1, '#f2d35a');
    g.set(x, y - 2, '#f2d35a');
  }
  return g.toCanvas();
}

function wallShape(g: PixelGrid, mask: number, big: boolean): boolean[] {
  const m: boolean[] = new Array(TILE * TILE).fill(false);
  const a = big ? 2 : 3;
  const b = big ? 9 : 8;
  const fill = (x0: number, y0: number, x1: number, y1: number): void => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m[y * TILE + x] = true;
  };
  fill(a, a, b, b);
  if (mask & 1) fill(3, 0, 8, a);
  if (mask & 2) fill(b, 3, 11, 8);
  if (mask & 4) fill(3, b, 8, 11);
  if (mask & 8) fill(0, 3, a, 8);
  return m;
}

function makeWall(stone: boolean, mask: number, gate: boolean, big: boolean, color: number): Canvas {
  const g = newGrid();
  const m = wallShape(g, mask, big);
  const base = stone ? '#9a98a2' : '#a8743b';
  const light = stone ? '#bfbdc8' : '#c68f4e';
  const dark = stone ? '#6e6c7a' : '#7a5128';
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      if (!m[y * TILE + x]) continue;
      let c = base;
      if (stone) {
        if (y % 3 === 2) c = dark;
        else if ((x + (Math.floor(y / 3) % 2) * 2) % 4 === 0) c = dark;
        else if (y % 3 === 0) c = light;
      } else {
        if (x % 2 === 0) c = light;
        if (x % 4 === 3) c = dark;
      }
      g.set(x, y, c);
    }
  }
  if (gate) {
    const horizontal = (mask & 10) !== 0 && (mask & 5) === 0;
    const floor = '#8a6a45';
    if (horizontal) {
      for (let y = 0; y < TILE; y++) for (let x = 4; x <= 7; x++) g.set(x, y, floor);
      g.rect(4, 3, 4, 1, '#4a3a2e');
      g.rect(4, 8, 4, 1, '#4a3a2e');
    } else {
      for (let x = 0; x < TILE; x++) for (let y = 4; y <= 7; y++) g.set(x, y, floor);
      g.rect(3, 4, 1, 4, '#4a3a2e');
      g.rect(8, 4, 1, 4, '#4a3a2e');
    }
  }
  g.innerOutline(OUTLINE, true);
  if (gate || (stone && big)) {
    const kc = KINGDOM_COLORS[color % KINGDOM_COLORS.length];
    g.set(2, 1, OUTLINE);
    g.rect(2, 0, 3, 1, kc);
    g.rect(2, 2, 1, 1, OUTLINE);
  }
  return g.toCanvas();
}

function houseColors(race: number, roof: string): Record<string, string> {
  const walls = ['#d9b98a', '#c9d9a0', '#7a4a3a', '#a7a3ad'];
  const wall = walls[race] || walls[0];
  return { o: OUTLINE, r: roof, R: shade(roof, 1.25), w: wall, g: '#8cc5e8', d: '#6a4528' };
}

function makeBuilding(b: number, bvar: number, color: number, race: number, mask: number): Canvas {
  const kc = KINGDOM_COLORS[color % KINGDOM_COLORS.length];
  if (b === B.HOUSE) {
    const g = newGrid();
    g.rows(HOUSE_ROWS, houseColors(race, kc), 0, 0);
    if (race === 3) g.rect(8, 0, 2, 2, '#6c6674');
    return g.toCanvas();
  }
  if (b === B.CENTER) {
    const g = newGrid();
    g.rows(CENTER_ROWS, { o: OUTLINE, c: kc, p: '#7a5128', y: '#ffd23a', r: '#e8541c', g: '#a9a6b0' }, 0, 0);
    return g.toCanvas();
  }
  if (b === B.FARM) {
    const g = newGrid();
    const rnd = seeded(77 + bvar);
    g.rect(0, 0, 12, 12, '#a87a44');
    for (let y = 1; y < 12; y += 3) g.rect(0, y, 12, 1, '#7d5630');
    for (let y = 0; y < 12; y += 3) {
      for (let x = 0; x < 12; x += 2) {
        g.set(x + (rnd() < 0.5 ? 0 : 1), y, bvar ? '#f2d35a' : '#8cc63f');
        g.set(x, y + 1, bvar ? '#d4a52f' : '#5fae3c');
      }
    }
    return g.toCanvas();
  }
  if (b === B.PALISADE) return makeWall(false, mask, false, false, color);
  if (b === B.WALL) return makeWall(true, mask, false, false, color);
  if (b === B.GATE) return makeWall(bvar === 1, mask, true, bvar === 1, color);
  if (b === B.STOCKPILE) {
    const g = newGrid();
    g.rect(1, 6, 10, 2, '#a8743b');
    g.rect(1, 8, 10, 2, '#8c5e2f');
    g.rect(2, 4, 8, 2, '#c68f4e');
    g.rect(1, 10, 4, 1, '#7a5128');
    g.rect(7, 2, 4, 3, '#a9a6b0');
    g.rect(8, 2, 2, 1, '#cfccd6');
    g.innerOutline(OUTLINE, false);
    return g.toCanvas();
  }
  return newGrid().toCanvas();
}

function makeKeep(color: number): Canvas {
  const kc = KINGDOM_COLORS[color % KINGDOM_COLORS.length];
  const S = TILE * 2;
  const g = new PixelGrid(S, S);
  g.rect(3, 9, 18, 14, '#a3a1ab');
  for (let y = 11; y < 23; y += 3) g.rect(3, y, 18, 1, '#74727e');
  for (let x = 3; x < 21; x += 4) g.rect(x, 6, 3, 3, '#a3a1ab');
  g.rect(0, 5, 6, 18, '#8d8b97');
  g.rect(18, 5, 6, 18, '#8d8b97');
  for (let x = 0; x < 6; x += 3) {
    g.rect(x, 2, 2, 3, '#8d8b97');
    g.rect(x + 18, 2, 2, 3, '#8d8b97');
  }
  g.rect(9, 14, 6, 9, '#5a3d24');
  g.rect(10, 13, 4, 1, '#5a3d24');
  g.rect(3, 12, 1, 3, '#2a1f2d');
  g.rect(20, 12, 1, 3, '#2a1f2d');
  g.rect(11, 1, 1, 6, '#5a3d24');
  g.rect(12, 1, 5, 3, kc);
  g.innerOutline(OUTLINE, false);
  return g.toCanvas();
}

function makeUnit(kind: number, color: number, frame: number): Canvas {
  const g = new PixelGrid(UNIT_W, UNIT_H);
  if (kind < 4) {
    const cloth = color >= KINGDOM_COLORS.length ? NEUTRAL_CLOTH : KINGDOM_COLORS[color];
    g.rows(humanoidRows(kind, frame), { o: OUTLINE, h: HAIR[kind], s: SKIN[kind], e: OUTLINE, x: SKIN[kind], b: cloth, p: '#4a3a2e', w: '#fffbe8', r: '#c0622f' }, 1, 3);
  } else if (kind === 4) {
    g.rows(frame ? SHEEP_ROWS_B : SHEEP_ROWS, { o: OUTLINE, w: '#f6f3ea', d: '#4a3a3a', l: '#4a3a3a' }, 0, 6);
  } else if (kind === 5) {
    g.rows(frame ? WOLF_ROWS_B : WOLF_ROWS, { o: OUTLINE, g: '#8e8f9c', G: '#c9cad4', e: '#ffd23a', n: '#2a1f2d' }, 0, 6);
  } else {
    g.rows(BEAR_ROWS, { o: OUTLINE, b: '#8a5a33', e: '#ffd23a', n: '#2a1f2d' }, 0, 4);
    if (frame) g.set(3, 12, OUTLINE);
  }
  const c = document.createElement('canvas');
  c.width = UNIT_W;
  c.height = UNIT_H;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = 'rgba(30,20,30,0.28)';
  ctx.fillRect(2, UNIT_H - 2, UNIT_W - 4, 1);
  ctx.drawImage(g.toCanvas(), 0, 0);
  return c;
}

function makeBubble(code: number): Canvas {
  const g = new PixelGrid(BUBBLE_W, BUBBLE_H);
  g.rows(bubbleRows(), { o: '#4a3f52', w: '#ffffff' }, 0, 0);
  const rows = ICON_ROWS[code];
  if (rows) g.rows(rows, { o: '#4a3f52', b: '#a8743b', n: '#e0b070', g: '#9a98a2', h: '#cfccd6', y: '#e8b832', r: '#d9473f' }, 2, 2);
  return g.toCanvas();
}

export function unitIconUrl(kind: number): string {
  return getBank().unit(kind, UNIT_COLORS - 1, 0).toDataURL();
}

export { hash2 };
