import { T } from '../shared/constants';
import { terrainSwatch } from '../render/art/terrain';
import { treeSprite } from '../render/art/objects';
import { getSprite } from '../render/art/chunk';
import { imgToCanvas, spriteIcon } from '../render/art/dom';
import { newImg } from '../render/art/img';
import { unitImage, NEUTRAL_COLOR } from '../render/art/units';

// The pictures of the dock that are the art of the map itself: the swatch of a terrain, the tree and the creatures, each drawn once and kept.
// Every other icon of the game is an icon of the icon set (pixelIcons.tsx), drawn on the 16 by 16 grid of docs/art-bible.md.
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
