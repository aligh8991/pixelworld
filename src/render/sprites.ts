import { KINGDOM_COLORS } from '../shared/constants';
import { PixelGrid } from './pixel';
import { OUTLINE, SKIN, HAIR, NEUTRAL_CLOTH } from './palette';
import { humanoidRows, SHEEP_ROWS, SHEEP_ROWS_B, WOLF_ROWS, WOLF_ROWS_B, BEAR_ROWS, ICON_ROWS, bubbleRows, UNIT_W, UNIT_H, BUBBLE_W, BUBBLE_H } from './spriteData';

type Canvas = HTMLCanvasElement;

export const UNIT_COLORS = 9;
const ATLAS_COLS = 18;

export interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Units and speech bubbles. Terrain, objects and buildings live in render/art.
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
