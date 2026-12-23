import { KINGDOM_COLORS } from '../shared/constants';
import type { KingdomInfo } from '../shared/protocol';

// The map layers, as in WorldBox: a colour laid over the land to show who holds it. One button on the dock steps through them.
// - kingdoms: every tile in the colour of the kingdom that holds it (the villages of one kingdom share a colour);
// - villages: every tile in a colour of its own village, so the lands of the villages of one kingdom can be told apart;
// - borders: only the edge of every kingdom's land, so the map under it stays clear.
// The layer is made as one picture with a pixel for every tile (see buildOverlay) and drawn scaled over the map by OverlayLayer.tsx. It is made again when the owners of tiles change.
// This file has no colour written out: the kingdom colours are those of constants.ts, and the village colours are worked out from the number of the village.
export type OverlayMode = 'off' | 'kingdoms' | 'villages' | 'borders';
export const OVERLAYS: OverlayMode[] = ['off', 'kingdoms', 'villages', 'borders'];
export const OVERLAY_NAME: Record<OverlayMode, string> = {
  off: 'Map layer: off',
  kingdoms: 'Map layer: kingdoms',
  villages: 'Map layer: villages',
  borders: 'Map layer: borders',
};
// how see-through the fill of a layer is, and how strong a border is, from 0 to 255
export const FILL_ALPHA = 120;
export const BORDER_ALPHA = 235;

export function nextOverlay(mode: OverlayMode): OverlayMode {
  return OVERLAYS[(OVERLAYS.indexOf(mode) + 1) % OVERLAYS.length];
}

// red, green and blue (0 to 255) of a colour written for CSS as #rrggbb, #rgb or rgb(...); grey when it is written some other way
export function parseColor(css: string): number[] {
  const text = css.trim();
  const six = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text);
  if (six) return [parseInt(six[1], 16), parseInt(six[2], 16), parseInt(six[3], 16)];
  const three = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(text);
  if (three) return [parseInt(three[1] + three[1], 16), parseInt(three[2] + three[2], 16), parseInt(three[3] + three[3], 16)];
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(text);
  if (rgb) return [Math.min(255, Number(rgb[1])), Math.min(255, Number(rgb[2])), Math.min(255, Number(rgb[3]))];
  return [128, 128, 128];
}

export function kingdomColor(color: number): number[] {
  return parseColor(KINGDOM_COLORS[((color % KINGDOM_COLORS.length) + KINGDOM_COLORS.length) % KINGDOM_COLORS.length]);
}

// a colour for a village, from its number: the hue steps round the wheel, so neighbours differ
export function villageColor(id: number): number[] {
  const h = ((id * 47) % 360) / 60;
  const s = 0.7;
  const l = 0.5;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = l - c / 2;
  const f = Math.floor(h) % 6;
  const rgb = f === 0 ? [c, x, 0] : f === 1 ? [x, c, 0] : f === 2 ? [0, c, x] : f === 3 ? [0, x, c] : f === 4 ? [x, 0, c] : [c, 0, x];
  return rgb.map((v) => Math.round((v + m) * 255));
}

// the owner of every changed tile from a frame of the simulation: six numbers per tile, its number first and its owner last (see patches in protocol.ts)
export function applyOwnerPatches(owner: Int16Array, patches: Int32Array): void {
  for (let k = 0; k + 5 < patches.length; k += 6) {
    const idx = patches[k];
    if (idx >= 0 && idx < owner.length) owner[idx] = patches[k + 5];
  }
}

// The picture of a layer: size * size pixels of red, green, blue and alpha, a pixel for every tile. Nothing is drawn (alpha 0) for tiles that nobody holds or whose village is not in the list.
export function buildOverlay(size: number, owner: Int16Array, list: KingdomInfo[], mode: OverlayMode): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  if (mode === 'off') return out;
  let top = 0;
  for (const k of list) if (k.alive && k.id > top) top = k.id;
  // the kingdom of every village, and the colour of every kingdom (that of its first village, or of the village that gave it its number)
  const kid = new Int32Array(top + 1).fill(-1);
  for (const k of list) if (k.alive && k.id >= 0) kid[k.id] = k.kingdom === undefined ? k.id : k.kingdom;
  const kcolor = new Map<number, number[]>();
  for (const k of list) {
    if (!k.alive || k.id < 0) continue;
    if (!kcolor.has(kid[k.id]) || k.id === kid[k.id]) kcolor.set(kid[k.id], kingdomColor(k.color));
  }
  const rgbOf = (id: number): number[] => (mode === 'villages' ? villageColor(id) : kcolor.get(kid[id]) || [128, 128, 128]);
  const kingdomAt = (x: number, y: number, own: number): number => {
    if (x < 0 || y < 0 || x >= size || y >= size) return own;
    const id = owner[y * size + x];
    return id >= 0 && id <= top ? kid[id] : -1;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const id = owner[y * size + x];
      if (id < 0 || id > top || kid[id] < 0) continue;
      const at = (y * size + x) * 4;
      if (mode === 'borders') {
        const mine = kid[id];
        if (kingdomAt(x - 1, y, mine) === mine && kingdomAt(x + 1, y, mine) === mine && kingdomAt(x, y - 1, mine) === mine && kingdomAt(x, y + 1, mine) === mine) continue;
        const c = rgbOf(id);
        out[at] = c[0];
        out[at + 1] = c[1];
        out[at + 2] = c[2];
        out[at + 3] = BORDER_ALPHA;
      } else {
        const c = rgbOf(id);
        out[at] = c[0];
        out[at + 1] = c[1];
        out[at + 2] = c[2];
        out[at + 3] = FILL_ALPHA;
      }
    }
  }
  return out;
}
