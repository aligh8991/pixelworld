import { describe, it, expect } from 'vitest';
import type { KingdomInfo } from '../src/shared/protocol';
import { OVERLAYS, nextOverlay, parseColor, villageColor, applyOwnerPatches, buildOverlay, FILL_ALPHA, BORDER_ALPHA } from '../src/ui/overlay';

// The map layers: the picture of who holds which tile.

function village(id: number, kingdom: number, color: number, alive = true): KingdomInfo {
  return { id, name: 'V' + id, race: 0, color, alive, pop: 10, housing: 10, wealth: 0, popularity: 50, stage: 0, stageDone: 0, food: 0, wood: 0, stone: 0, x: 0, y: 0, army: 0, kingdom };
}

function pixel(img: Uint8ClampedArray, size: number, x: number, y: number): number[] {
  const at = (y * size + x) * 4;
  return [img[at], img[at + 1], img[at + 2], img[at + 3]];
}

describe('map layers', () => {
  it('step from one to the next and round again', () => {
    expect(OVERLAYS[0]).toBe('off');
    let m = OVERLAYS[0];
    const seen: string[] = [];
    for (let i = 0; i < OVERLAYS.length; i++) {
      m = nextOverlay(m);
      seen.push(m);
    }
    expect(seen).toEqual(['kingdoms', 'villages', 'borders', 'off']);
  });

  it('read the colours of the kingdoms and make a different colour for each village', () => {
    expect(parseColor('#ff8000')).toEqual([255, 128, 0]);
    expect(parseColor('#f80')).toEqual([255, 136, 0]);
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
    expect(parseColor('purple')).toEqual([128, 128, 128]);
    const a = villageColor(1);
    const b = villageColor(2);
    expect(a).not.toEqual(b);
    for (const v of a.concat(b)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(255);
    }
  });

  it('take the owners of the tiles that changed from a frame', () => {
    const owner = new Int16Array(16).fill(-1);
    // two tiles: number 5 now held by village 3, number 9 held by nobody; the numbers between are ground, resource, building and variant
    applyOwnerPatches(owner, new Int32Array([5, 1, 0, 0, 0, 3, 9, 1, 0, 0, 0, -1, 99, 1, 0, 0, 0, 7]));
    expect(owner[5]).toBe(3);
    expect(owner[9]).toBe(-1);
    expect(Array.from(owner).filter((v) => v !== -1).length).toBe(1);
  });

  it('paint a kingdom in one colour and each village in its own', () => {
    const size = 4;
    const owner = new Int16Array(size * size).fill(-1);
    owner[0] = 0;
    owner[1] = 1;
    owner[2] = 2;
    // villages 0 and 1 are one kingdom (0); village 2 is a kingdom of its own, in another colour; village 3 is gone
    const list = [village(0, 0, 0), village(1, 0, 0), village(2, 2, 1), village(3, 3, 2, false)];
    const kingdoms = buildOverlay(size, owner, list, 'kingdoms');
    expect(pixel(kingdoms, size, 0, 0).slice(0, 3)).toEqual(pixel(kingdoms, size, 1, 0).slice(0, 3));
    expect(pixel(kingdoms, size, 0, 0)[3]).toBe(FILL_ALPHA);
    expect(pixel(kingdoms, size, 2, 0).slice(0, 3)).not.toEqual(pixel(kingdoms, size, 0, 0).slice(0, 3));
    expect(pixel(kingdoms, size, 3, 0)[3]).toBe(0);
    const villages = buildOverlay(size, owner, list, 'villages');
    expect(pixel(villages, size, 0, 0).slice(0, 3)).not.toEqual(pixel(villages, size, 1, 0).slice(0, 3));
    const off = buildOverlay(size, owner, list, 'off');
    expect(Array.from(off).every((v) => v === 0)).toBe(true);
  });

  it('draw only the edge of a kingdom for borders, and none between the villages of one kingdom', () => {
    const size = 5;
    const owner = new Int16Array(size * size).fill(-1);
    // a block of 3 by 3 tiles: its left column is village 0, the rest village 1, both of kingdom 0
    for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) owner[y * size + x] = x === 1 ? 0 : 1;
    const list = [village(0, 0, 0), village(1, 0, 0)];
    const img = buildOverlay(size, owner, list, 'borders');
    expect(pixel(img, size, 2, 2)[3]).toBe(0);
    expect(pixel(img, size, 1, 2)[3]).toBe(BORDER_ALPHA);
    expect(pixel(img, size, 3, 3)[3]).toBe(BORDER_ALPHA);
    expect(pixel(img, size, 0, 0)[3]).toBe(0);
  });
});
