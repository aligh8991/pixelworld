import { PixelGrid } from './pixel';
import { bubbleRows, ICON_ROWS, BUBBLE_W, BUBBLE_H } from './spriteData';

// Speech bubbles shown above working units. People and animals are drawn by render/art/units.
const cache: Record<number, HTMLCanvasElement> = {};

export function getBubbleCanvas(code: number): HTMLCanvasElement {
  let c = cache[code];
  if (!c) {
    const g = new PixelGrid(BUBBLE_W, BUBBLE_H);
    g.rows(bubbleRows(), { o: '#4a3f52', w: '#ffffff' }, 0, 0);
    const rows = ICON_ROWS[code];
    if (rows) g.rows(rows, { o: '#4a3f52', b: '#a8743b', n: '#e0b070', g: '#9a98a2', h: '#cfccd6', y: '#e8b832', r: '#d9473f' }, 2, 2);
    c = g.toCanvas();
    cache[code] = c;
  }
  return c;
}
