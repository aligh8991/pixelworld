import { T } from '../shared/constants';
import { terrainSwatch } from '../render/art/terrain';
import { treeSprite } from '../render/art/objects';
import { getSprite } from '../render/art/chunk';
import { imgToCanvas, spriteIcon } from '../render/art/dom';
import { newImg } from '../render/art/img';
import { unitImage, NEUTRAL_COLOR } from '../render/art/units';

const cache: Record<string, string> = {};

export function terrainIcon(t: number): string {
  const key = 't' + t;
  if (!cache[key]) {
    const img = newImg(16, 16);
    img.px.set(terrainSwatch(t, 16));
    cache[key] = imgToCanvas(img).toDataURL();
  }
  return cache[key];
}

export function treeIcon(): string {
  if (!cache.tree) cache.tree = spriteIcon(getSprite('tree1', () => treeSprite(1)), terrainSwatch(T.GRASS, 32), 32).toDataURL();
  return cache.tree;
}

export function unitIcon(kind: number): string {
  const key = 'u' + kind;
  if (!cache[key]) cache[key] = imgToCanvas(unitImage({ kind, sex: 0, stage: 1, role: 0, look: 0, color: NEUTRAL_COLOR, frame: 0 })).toDataURL();
  return cache[key];
}

function drawIcon(key: string, draw: (ctx: CanvasRenderingContext2D) => void): string {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas');
  c.width = 12;
  c.height = 12;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  cache[key] = c.toDataURL();
  return cache[key];
}

// a 12x12 icon drawn pixel by pixel: the function gives the color of each pixel, or null to leave it empty
function pixelIcon(key: string, color: (x: number, y: number) => string | null): string {
  return drawIcon(key, (ctx) => {
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        const c = color(x, y);
        if (c) {
          ctx.fillStyle = c;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });
}

const INK = '#2a1f2d';

export function smiteIcon(): string {
  return drawIcon('smite', (ctx) => {
    ctx.fillStyle = '#2a1f2d';
    ctx.fillRect(1, 1, 10, 10);
    ctx.fillStyle = '#d9473f';
    for (let i = 2; i < 10; i++) {
      ctx.fillRect(i, i, 1, 1);
      ctx.fillRect(11 - i, i, 1, 1);
    }
  });
}

// a broken wall with a red crack: knocks buildings down
export function wreckIcon(): string {
  return drawIcon('wreck', (ctx) => {
    ctx.fillStyle = '#2a1f2d';
    ctx.fillRect(1, 1, 10, 10);
    ctx.fillStyle = '#a58b6b';
    ctx.fillRect(2, 7, 8, 3);
    ctx.fillStyle = '#d8d0c0';
    ctx.fillRect(2, 5, 3, 2);
    ctx.fillRect(7, 4, 3, 3);
    ctx.fillStyle = '#d9473f';
    ctx.fillRect(5, 2, 2, 3);
    ctx.fillRect(4, 3, 4, 1);
  });
}

export function handIcon(): string {
  return drawIcon('hand', (ctx) => {
    ctx.fillStyle = '#2a1f2d';
    ctx.fillRect(2, 5, 8, 6);
    ctx.fillRect(3, 2, 1, 4);
    ctx.fillRect(5, 1, 1, 5);
    ctx.fillRect(7, 2, 1, 4);
    ctx.fillRect(9, 3, 1, 3);
    ctx.fillStyle = '#f1c7a0';
    ctx.fillRect(3, 6, 6, 4);
    ctx.fillRect(4, 3, 1, 3);
    ctx.fillRect(6, 2, 1, 4);
    ctx.fillRect(8, 3, 1, 3);
  });
}

// ---- icons of the interface: menu, pause, play, sun, moon, sun-and-moon, lock ----

export function menuIcon(): string {
  return pixelIcon('menu', (x, y) => (x >= 2 && x <= 9 && (y === 2 || y === 3 || y === 5 || y === 6 || y === 8 || y === 9) ? INK : null));
}

export function pauseIcon(): string {
  return pixelIcon('pause', (x, y) => (y >= 2 && y <= 9 && (x === 3 || x === 4 || x === 7 || x === 8) ? INK : null));
}

export function playIcon(): string {
  const len = [2, 3, 4, 5, 5, 4, 3, 2];
  return pixelIcon('play', (x, y) => (y >= 2 && y <= 9 && x >= 3 && x < 3 + len[y - 2] ? INK : null));
}

function dist(x: number, y: number, cx: number, cy: number): number {
  return Math.hypot(x - cx, y - cy);
}

// an outlined shape: where body gives a color the pixel has it, and pixels touching the shape get the ink outline
function outlined(key: string, body: (x: number, y: number) => string | null): string {
  return pixelIcon(key, (x, y) => {
    const c = body(x, y);
    if (c) return c;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx !== 0 || dy !== 0) && body(x + dx, y + dy)) return INK;
    return null;
  });
}

export function sunIcon(): string {
  return pixelIcon('sun', (x, y) => {
    const d = dist(x, y, 5.5, 5.5);
    if (d <= 2.6) return '#ffcf3a';
    if (d <= 3.6) return INK;
    const ax = Math.abs(x - 5.5);
    const ay = Math.abs(y - 5.5);
    if (ax < 1.2 && (y <= 1 || y >= 10)) return INK;
    if (ay < 1.2 && (x <= 1 || x >= 10)) return INK;
    if (ax > 3 && ax < 4.6 && ay > 3 && ay < 4.6) return INK;
    return null;
  });
}

export function moonIcon(): string {
  return outlined('moon', (x, y) => (dist(x, y, 5.5, 5.5) <= 4.3 && dist(x, y, 7.6, 4.4) > 3.4 ? '#f3ecc0' : null));
}

// half sun, half moon: the day runs by itself
export function autoIcon(): string {
  return outlined('auto', (x, y) => (dist(x, y, 5.5, 5.5) <= 4.3 ? (x < 6 ? '#ffcf3a' : '#cfe2ff') : null));
}

export function lockIcon(): string {
  return pixelIcon('lock', (x, y) => {
    if (y >= 6 && y <= 10 && x >= 2 && x <= 9) return y === 8 && (x === 5 || x === 6) ? INK : y === 6 || y === 10 || x === 2 || x === 9 ? INK : '#8a5a2b';
    if (y >= 2 && y <= 5 && (x === 3 || x === 8)) return INK;
    if (y === 1 && x >= 4 && x <= 7) return INK;
    return null;
  });
}
