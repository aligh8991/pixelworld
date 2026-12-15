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
