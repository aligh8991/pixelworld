import { describe, it, expect } from 'vitest';
import { KIND, KINGDOM_COLORS, JOB, ST } from '../src/shared/constants';
import { STAGE, ROLE, stageOf, roleOf, unitKey } from '../src/shared/look';
import { emptyWorld, initUnit } from '../src/sim/world';
import { serializeWorld, deserializeWorld } from '../src/sim/serialize';
import { unitImage, UNIT_CELL_W, NEUTRAL_COLOR } from '../src/render/art/units';
import { cr, cb, ca } from '../src/render/art/color';
import type { UnitSpec } from '../src/render/art/units';
import type { Img } from '../src/render/art/img';

function spec(kind: number, sex: number, stage: number, over: Partial<UnitSpec> = {}): UnitSpec {
  return { kind, sex, stage, role: 0, look: 37, color: 0, frame: 0, ...over };
}

function bounds(img: Img) {
  let x0 = 999;
  let y0 = 999;
  let x1 = -1;
  let y1 = -1;
  let n = 0;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (ca(img.px[y * img.w + x]) === 255) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
        n++;
      }
    }
  }
  return { w: x1 - x0 + 1, h: y1 - y0 + 1, x0, y0, x1, y1, n };
}

function diff(a: Img, b: Img): number {
  let d = 0;
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) d++;
  return d;
}

function flatWorld() {
  const n = 16 * 16;
  return emptyWorld(1, 16, 'continents', new Uint8Array(n).fill(3), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
}

describe('age stages and roles', () => {
  it('maps age to child, adult and elder', () => {
    expect(stageOf(KIND.HUMAN, 2, 80)).toBe(STAGE.CHILD);
    expect(stageOf(KIND.HUMAN, 30, 80)).toBe(STAGE.ADULT);
    expect(stageOf(KIND.HUMAN, 70, 80)).toBe(STAGE.ELDER);
    // animals are never drawn as babies or as old animals
    expect(stageOf(KIND.SHEEP, 1, 50)).toBe(STAGE.ADULT);
    expect(stageOf(KIND.WOLF, 49, 50)).toBe(STAGE.ADULT);
  });

  it('shows a tool only while a job is active', () => {
    expect(roleOf(JOB.WOOD, ST.WORK)).toBe(ROLE.WOOD);
    expect(roleOf(JOB.BUILD, ST.WALK)).toBe(ROLE.BUILD);
    expect(roleOf(JOB.WANDER, ST.WALK)).toBe(ROLE.NONE);
    expect(roleOf(JOB.WOOD, ST.FIGHT)).toBe(ROLE.NONE);
  });

  it('builds unique cache keys', () => {
    const keys = new Set<number>();
    for (let kind = 0; kind < 7; kind++) for (let sex = 0; sex < 2; sex++) for (let stage = 0; stage < 3; stage++) for (let frame = 0; frame < 6; frame++) keys.add(unitKey(kind, sex, stage, 1, 200, 8, frame));
    expect(keys.size).toBe(7 * 2 * 3 * 6);
  });
});

describe('sex and look in the simulation', () => {
  it('gives every unit a sex and a look, with both sexes present', () => {
    const w = flatWorld();
    for (let i = 0; i < 300; i++) initUnit(w, i, KIND.HUMAN, 5, 5, -1, 20);
    w.units.count = 300;
    let females = 0;
    const looks = new Set<number>();
    for (let i = 0; i < 300; i++) {
      females += w.units.sex[i];
      looks.add(w.units.look[i]);
    }
    expect(females).toBeGreaterThan(100);
    expect(females).toBeLessThan(200);
    expect(looks.size).toBeGreaterThan(80);
  });

  it('keeps sex and look through a save and load', () => {
    const w = flatWorld();
    for (let i = 0; i < 20; i++) initUnit(w, i, i % 4, 5, 5, -1, 20);
    w.units.count = 20;
    const w2 = deserializeWorld(serializeWorld(w));
    for (let i = 0; i < 20; i++) {
      expect(w2.units.sex[i]).toBe(w.units.sex[i]);
      expect(w2.units.look[i]).toBe(w.units.look[i]);
    }
  });

  it('still loads saves made before sex and look existed', () => {
    const w = flatWorld();
    for (let i = 0; i < 10; i++) initUnit(w, i, KIND.ELF, 5, 5, -1, 20);
    w.units.count = 10;
    const d = serializeWorld(w);
    delete d.units.sex;
    delete d.units.look;
    const w2 = deserializeWorld(d);
    const sexes = new Set<number>();
    for (let i = 0; i < 10; i++) sexes.add(w2.units.sex[i]);
    expect(sexes.size).toBe(2);
  });
});

describe('people sprites', () => {
  it('fits every race, sex, stage and frame inside the cell', () => {
    for (let kind = 0; kind < 4; kind++) {
      for (let sex = 0; sex < 2; sex++) {
        for (let stage = 0; stage < 3; stage++) {
          for (let frame = 0; frame < 6; frame++) {
            const img = unitImage(spec(kind, sex, stage, { role: ROLE.WOOD, frame }));
            expect(img.w).toBe(UNIT_CELL_W);
            const b = bounds(img);
            expect(b.n).toBeGreaterThan(30);
            expect(b.x0).toBeGreaterThanOrEqual(1);
            expect(b.y0).toBeGreaterThanOrEqual(1);
            expect(b.x1).toBeLessThanOrEqual(UNIT_CELL_W - 1);
          }
        }
      }
    }
  });

  it('is deterministic', () => {
    expect(diff(unitImage(spec(0, 1, 1)), unitImage(spec(0, 1, 1)))).toBe(0);
  });

  it('makes children smaller than adults and elders stooped', () => {
    for (let kind = 0; kind < 4; kind++) {
      const child = bounds(unitImage(spec(kind, 0, STAGE.CHILD)));
      const adult = bounds(unitImage(spec(kind, 0, STAGE.ADULT)));
      const elder = bounds(unitImage(spec(kind, 0, STAGE.ELDER)));
      expect(child.h).toBeLessThan(adult.h);
      expect(elder.h).toBeLessThanOrEqual(adult.h);
      expect(diff(unitImage(spec(kind, 0, STAGE.ELDER)), unitImage(spec(kind, 0, STAGE.ADULT)))).toBeGreaterThan(10);
    }
  });

  it('gives each race its own silhouette', () => {
    const human = bounds(unitImage(spec(KIND.HUMAN, 0, 1)));
    const elf = bounds(unitImage(spec(KIND.ELF, 0, 1)));
    const orc = bounds(unitImage(spec(KIND.ORC, 0, 1)));
    const dwarf = bounds(unitImage(spec(KIND.DWARF, 0, 1)));
    expect(elf.h).toBeGreaterThan(human.h);
    expect(dwarf.h).toBeLessThan(human.h);
    expect(orc.w).toBeGreaterThan(human.w);
    expect(dwarf.w).toBeGreaterThanOrEqual(human.w - 1);
  });

  it('draws men and women differently in every race', () => {
    for (let kind = 0; kind < 4; kind++) {
      expect(diff(unitImage(spec(kind, 0, 1)), unitImage(spec(kind, 1, 1)))).toBeGreaterThan(15);
    }
  });

  it('varies looks inside one race', () => {
    const seen = new Set<string>();
    for (const look of [0, 17, 85, 130, 200, 255]) seen.add(Array.from(unitImage(spec(KIND.HUMAN, 0, 1, { look })).px).join(','));
    expect(seen.size).toBe(6);
  });

  it('puts the kingdom color on the tunic', () => {
    let red = 0;
    let blue = 0;
    const a = unitImage(spec(KIND.HUMAN, 0, 1, { color: 0 }));
    const b = unitImage(spec(KIND.HUMAN, 0, 1, { color: 1 }));
    for (let i = 0; i < a.px.length; i++) {
      if (ca(a.px[i]) === 255 && cr(a.px[i]) > cb(a.px[i]) + 70) red++;
      if (ca(b.px[i]) === 255 && cb(b.px[i]) > cr(b.px[i]) + 50) blue++;
    }
    expect(red).toBeGreaterThan(8);
    expect(blue).toBeGreaterThan(8);
    expect(KINGDOM_COLORS.length).toBe(NEUTRAL_COLOR);
  });

  it('shows tools and animates work', () => {
    for (let role = 1; role <= 4; role++) {
      const bare = unitImage(spec(KIND.HUMAN, 0, 1, { role: 0 }));
      const tool = unitImage(spec(KIND.HUMAN, 0, 1, { role }));
      expect(diff(bare, tool)).toBeGreaterThan(3);
      expect(diff(unitImage(spec(KIND.HUMAN, 0, 1, { role, frame: 4 })), unitImage(spec(KIND.HUMAN, 0, 1, { role, frame: 5 })))).toBeGreaterThan(8);
    }
    expect(diff(unitImage(spec(KIND.ORC, 0, 1, { frame: 0 })), unitImage(spec(KIND.ORC, 0, 1, { frame: 1 })))).toBeGreaterThan(5);
  });
});

describe('walking', () => {
  it('has four different walking frames for every race, sex and age', () => {
    for (let kind = 0; kind < 4; kind++) {
      for (let sex = 0; sex < 2; sex++) {
        for (let stage = 0; stage < 3; stage++) {
          const frames = [0, 1, 2, 3].map((frame) => unitImage(spec(kind, sex, stage, { frame })));
          for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(diff(frames[i], frames[j])).toBeGreaterThan(0);
        }
      }
    }
  });

  it('lifts a different foot on the two stepping frames', () => {
    for (let kind = 0; kind < 4; kind++) {
      const a = unitImage(spec(kind, 0, 1, { frame: 1 }));
      const b = unitImage(spec(kind, 0, 1, { frame: 3 }));
      expect(diff(a, b)).toBeGreaterThan(4);
    }
  });
});

describe('animal sprites', () => {
  it('never draws baby or old animals and walks in four frames', () => {
    for (const kind of [KIND.SHEEP, KIND.WOLF, KIND.BEAR]) {
      const frames = [0, 1, 2, 3].map((frame) => unitImage(spec(kind, 0, STAGE.ADULT, { frame })));
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(diff(frames[i], frames[j])).toBeGreaterThan(0);
      expect(diff(unitImage(spec(kind, 0, STAGE.CHILD)), unitImage(spec(kind, 0, STAGE.ADULT)))).toBe(0);
    }
    expect(diff(unitImage(spec(KIND.SHEEP, 0, 1)), unitImage(spec(KIND.SHEEP, 1, 1)))).toBeGreaterThan(2);
  });
});
