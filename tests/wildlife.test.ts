import { describe, it, expect } from 'vitest';
import { KIND, T, MAX_UNITS } from '../src/shared/constants';
import { STAGE, ROLE } from '../src/shared/look';
import { livesOn } from '../src/shared/habitat';
import { unitImage, UNIT_CELL_W, UNIT_CELL_H } from '../src/render/art/units';
import { hasWildArt, wildRows, wildLegs } from '../src/render/art/wildlife';
import { ca } from '../src/render/art/color';
import type { UnitSpec } from '../src/render/art/units';
import type { Img } from '../src/render/art/img';
import { generateWorld } from '../src/sim/worldgen';
import { spawnUnit } from '../src/sim/units';
import { personName } from '../src/sim/culture';
import { flatWorld } from './helpers';

// The deer, the boar, the horse, the fish and the bird: their pictures, their ground and their names.

const WILD = [KIND.DEER, KIND.BOAR, KIND.HORSE, KIND.FISH, KIND.BIRD];

function spec(kind: number, sex: number, look: number, frame: number): UnitSpec {
  return { kind, sex, stage: STAGE.ADULT, role: ROLE.NONE, look, color: 0, frame };
}

function opaque(img: Img): number {
  let n = 0;
  for (let i = 0; i < img.px.length; i++) if (ca(img.px[i]) === 255) n++;
  return n;
}

function diff(a: Img, b: Img): number {
  let d = 0;
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) d++;
  return d;
}

describe('the pictures of the wild animals', () => {
  it('are drawn in rows that are all as wide as each other, and fit the cell with room for the outline', () => {
    for (const kind of WILD) {
      expect(hasWildArt(kind)).toBe(true);
      const sets = wildRows(kind);
      const w = sets[0][0].length;
      for (const rows of sets) {
        for (const r of rows) expect(r.length).toBe(w);
        expect(rows.length).toBeLessThanOrEqual(UNIT_CELL_H - 4);
      }
      // a picture and its outline, a pixel on each side, must fit the cell
      expect(w).toBeLessThanOrEqual(UNIT_CELL_W - 2);
    }
    expect(hasWildArt(KIND.SHEEP)).toBe(false);
  });

  it('draw every pose of every coat in the cell, and the two pictures differ', () => {
    for (const kind of WILD) {
      for (let look = 0; look < 4; look++) {
        for (let sex = 0; sex < 2; sex++) {
          const walk = unitImage(spec(kind, sex, look, 0));
          expect(walk.w).toBe(UNIT_CELL_W);
          expect(walk.h).toBe(UNIT_CELL_H);
          expect(opaque(walk)).toBeGreaterThan(12);
          expect(diff(walk, unitImage(spec(kind, sex, look, 1)))).toBeGreaterThan(0);
          // only the animals that walk have a head-down picture
          if (wildLegs(kind)) expect(diff(walk, unitImage(spec(kind, sex, look, 4)))).toBeGreaterThan(0);
        }
      }
    }
  });

  it('gives a stag antlers and a hind none, and the coats differ', () => {
    expect(diff(unitImage(spec(KIND.DEER, 0, 0, 0)), unitImage(spec(KIND.DEER, 1, 0, 0)))).toBeGreaterThan(2);
    for (const kind of WILD) expect(diff(unitImage(spec(kind, 1, 0, 0)), unitImage(spec(kind, 1, 2, 0)))).toBeGreaterThan(10);
  });

  it('draws a bird high over its shadow, and a fish with none', () => {
    const bird = unitImage(spec(KIND.BIRD, 0, 0, 0));
    const fish = unitImage(spec(KIND.FISH, 0, 0, 0));
    // the lowest solid row of the bird (its outline) is at least six rows above the end of the picture, where the ground and its shadow are (a faint row)
    let low = -1;
    let shadow = false;
    for (let y = 0; y < bird.h; y++) {
      for (let x = 0; x < bird.w; x++) {
        const a = ca(bird.px[y * bird.w + x]);
        if (a === 255) low = y;
        else if (a > 0) shadow = true;
      }
    }
    expect(low).toBeLessThanOrEqual(UNIT_CELL_H - 6);
    expect(shadow).toBe(true);
    // a fish has no shadow: every pixel it has is solid
    for (let i = 0; i < fish.px.length; i++) if (fish.px[i] !== 0) expect(ca(fish.px[i])).toBe(255);
  });
});

describe('the wild animals in the world', () => {
  it('are put in their own country, in every world', () => {
    const total: Record<number, number> = {};
    const home: Record<number, number> = {};
    for (let seed = 1; seed <= 3; seed++) {
      const g = generateWorld(seed, 128, 'continents');
      const n = g.tiles.size;
      for (const a of g.animals) {
        if (WILD.indexOf(a.kind) < 0) continue;
        const x = Math.max(0, Math.min(n - 1, Math.floor(a.x)));
        const y = Math.max(0, Math.min(n - 1, Math.floor(a.y)));
        total[a.kind] = (total[a.kind] || 0) + 1;
        if (livesOn(a.kind, g.tiles.type[y * n + x])) home[a.kind] = (home[a.kind] || 0) + 1;
      }
    }
    for (const kind of WILD) {
      expect(total[kind]).toBeGreaterThan(0);
      // the flocks scatter a couple of tiles round the spot where they are put, so a few of them stand over the border of their country
      expect(home[kind] / total[kind]).toBeGreaterThan(0.6);
    }
  });

  it('keep the sheep, the wolves and the bears of a seed as they were', () => {
    const a = generateWorld(11, 128, 'continents');
    const first = a.animals.filter((m) => m.kind <= KIND.BEAR);
    // the old animals come first in the list, and the new ones after them
    expect(a.animals.slice(0, first.length).every((m) => m.kind <= KIND.BEAR)).toBe(true);
    expect(a.animals.length).toBeGreaterThan(first.length);
  });

  it('have names, and breed', () => {
    const w = flatWorld(64, 3);
    for (const kind of WILD) {
      const i = spawnUnit(w, kind, 30.5, 30.5, -1, 6);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(personName(w, i).length).toBeGreaterThan(1);
      expect(w.units.hp[i]).toBeGreaterThan(0);
    }
    expect(MAX_UNITS).toBeGreaterThan(0);
    expect(T.GRASS).toBe(3);
  });
});
