import { describe, it, expect } from 'vitest';
import { T } from '../src/shared/constants';
import { treeSpriteFor } from '../src/render/art/chunk';
import { leafyTreeSprite, treeLeavesRamp, autumnTreeSprite, birchSprite, cactusSprite, palmSprite, acaciaSprite, baobabSprite, jungleTreeSprite, spruceSprite, tundraTreeSprite, frostShrubSprite, dryShrubSprite, deadTreeSprite } from '../src/render/art/trees';
import type { Img, Sprite } from '../src/render/art/img';

function bounds(img: Img) {
  let x0 = 9999;
  let y0 = 9999;
  let x1 = -1;
  let y1 = -1;
  let n = 0;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.px[y * img.w + x] !== 0) {
        n++;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  return { x0, y0, x1, y1, n, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const ALL: Record<string, () => Sprite> = {
  leafy: () => leafyTreeSprite(0, treeLeavesRamp()),
  autumn0: () => autumnTreeSprite(0, 0),
  autumn1: () => autumnTreeSprite(1, 1),
  autumn2: () => autumnTreeSprite(2, 2),
  birch0: () => birchSprite(0),
  birch1: () => birchSprite(1),
  cactus0: () => cactusSprite(0),
  cactus1: () => cactusSprite(1),
  cactus2: () => cactusSprite(2),
  palm0: () => palmSprite(0),
  palm1: () => palmSprite(1),
  acacia0: () => acaciaSprite(0),
  acacia1: () => acaciaSprite(1),
  baobab: () => baobabSprite(0),
  jungle0: () => jungleTreeSprite(0),
  jungle1: () => jungleTreeSprite(1),
  spruce: () => spruceSprite(0, false),
  spruceSnow: () => spruceSprite(1, true),
  tundra: () => tundraTreeSprite(0),
  frost: () => frostShrubSprite(0),
  shrub: () => dryShrubSprite(0),
  dead0: () => deadTreeSprite(0),
  dead1: () => deadTreeSprite(1),
};

describe('biome trees', () => {
  it('draws every new tree inside its canvas, standing on its anchor', () => {
    for (const name of Object.keys(ALL)) {
      const s = ALL[name]();
      const b = bounds(s.img);
      expect(b.n, name).toBeGreaterThan(60);
      expect(b.x0, name).toBeGreaterThanOrEqual(0);
      expect(b.x1, name).toBeLessThan(s.img.w);
      expect(b.y1, name).toBeLessThan(s.img.h);
      expect(s.ax, name).toBeLessThan(s.img.w);
      expect(s.ay, name).toBeLessThan(s.img.h);
      expect(s.ay, name).toBeGreaterThan(b.y0);
    }
  });

  it('is deterministic', () => {
    for (const name of Object.keys(ALL)) expect(Array.from(ALL[name]().img.px)).toEqual(Array.from(ALL[name]().img.px));
  });

  it('makes jungle giants and baobabs bigger than a cactus or a shrub', () => {
    expect(bounds(jungleTreeSprite(0).img).n).toBeGreaterThan(bounds(cactusSprite(0).img).n * 2);
    expect(bounds(baobabSprite(0).img).h).toBeGreaterThan(bounds(dryShrubSprite(0).img).h * 2);
  });

  it('gives each biome its own trees', () => {
    const sprites = (t: number): Set<Sprite> => {
      const set = new Set<Sprite>();
      for (let h = 1; h < 600; h += 1) set.add(treeSpriteFor(t, (h * 2654435761) % 4294967296));
      return set;
    };
    const grass = sprites(T.GRASS);
    for (const t of [T.DESERT, T.SAVANNA, T.JUNGLE, T.TAIGA, T.TUNDRA, T.AUTUMN]) {
      const mine = sprites(t);
      expect(mine.size).toBeGreaterThan(1);
      expect(Array.from(mine).some((s) => !grass.has(s))).toBe(true);
    }
    for (const s of Array.from(sprites(T.DESERT))) expect(grass.has(s)).toBe(false);
  });
});
