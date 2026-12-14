import { T, KIND } from '../shared/constants';
import { getBank, unitIconUrl } from '../render/sprites';

const cache: Record<string, string> = {};

function make(key: string, draw: (ctx: CanvasRenderingContext2D) => void, size: number): string {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  cache[key] = c.toDataURL();
  return cache[key];
}

export function terrainIcon(t: number): string {
  return make('t' + t, (ctx) => ctx.drawImage(getBank().terrain(t, 1), 0, 0), 12);
}

export function treeIcon(): string {
  return make('tree', (ctx) => {
    ctx.drawImage(getBank().terrain(T.GRASS, 0), 0, 0);
    ctx.drawImage(getBank().tree(1, false), 0, 0);
  }, 12);
}

export function unitIcon(kind: number): string {
  return unitIconUrl(kind);
}

export function smiteIcon(): string {
  return make('smite', (ctx) => {
    ctx.fillStyle = '#2a1f2d';
    ctx.fillRect(1, 1, 10, 10);
    ctx.fillStyle = '#d9473f';
    for (let i = 2; i < 10; i++) {
      ctx.fillRect(i, i, 1, 1);
      ctx.fillRect(11 - i, i, 1, 1);
    }
  }, 12);
}

export function handIcon(): string {
  return make('hand', (ctx) => {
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
  }, 12);
}

export { KIND };
