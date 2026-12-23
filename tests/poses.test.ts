import { describe, it, expect } from 'vitest';
import { KIND, T } from '../src/shared/constants';
import { ROLE, STAGE, unitKey } from '../src/shared/look';
import { B } from '../src/shared/constants';
import { BX } from '../src/shared/buildings';
import { unitImage, UNIT_CELL_W, UNIT_CELL_H } from '../src/render/art/units';
import { posedUnitImage } from '../src/render/art/poses';
import { ca } from '../src/render/art/color';
import type { UnitSpec } from '../src/render/art/units';
import type { Img } from '../src/render/art/img';
import { createKingdom } from '../src/sim/kingdom';
import { spawnUnit } from '../src/sim/units';
import { step } from '../src/sim/step';
import { setLaws } from '../src/sim/laws';
import { isRanked } from '../src/sim/duties';
import { soldier } from '../src/sim/war';
import { setStatus, STATUS } from '../src/sim/status';
import { ACT, startRoutine, activityName } from '../src/sim/daily';
import { poseOf } from '../src/sim/pose';
import { flatWorld } from './helpers';
import type { World, Kingdom } from '../src/sim/world';

// The poses of a person: drowning, burning, frozen, stunned, and the activities of the day.

function spec(kind: number, sex: number, role: number, frame: number): UnitSpec {
  return { kind, sex, stage: STAGE.ADULT, role, look: 37, color: 0, frame };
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

const POSES = [ROLE.REST, ROLE.PRAY, ROLE.TALK, ROLE.FISH, ROLE.HUNT, ROLE.FORGE, ROLE.DROWN, ROLE.BURN, ROLE.FROZEN, ROLE.STUNNED];

describe('the pictures of the poses', () => {
  it('draw every pose of every race and sex inside the cell, unlike the plain picture, and move between the two frames', () => {
    for (let kind = 0; kind < 4; kind++) {
      for (let sex = 0; sex < 2; sex++) {
        const plain = unitImage(spec(kind, sex, ROLE.NONE, 0));
        for (const role of POSES) {
          const a = posedUnitImage(spec(kind, sex, role, 4));
          const b = posedUnitImage(spec(kind, sex, role, 5));
          expect(a.w).toBe(UNIT_CELL_W);
          expect(a.h).toBe(UNIT_CELL_H);
          expect(opaque(a)).toBeGreaterThan(30);
          expect(diff(a, plain)).toBeGreaterThan(3);
          // sitting still is the one pose that does not move
          if (role !== ROLE.REST) expect(diff(a, b)).toBeGreaterThan(0);
        }
      }
    }
  });

  it('leave the tools of work and the plain picture as they were', () => {
    for (const role of [ROLE.NONE, ROLE.WOOD, ROLE.STONE, ROLE.FARM, ROLE.BUILD, ROLE.SOLDIER]) {
      expect(diff(posedUnitImage(spec(KIND.HUMAN, 0, role, 4)), unitImage(spec(KIND.HUMAN, 0, role, 4)))).toBe(0);
    }
  });

  it('let a burning person who walks keep the walking frames', () => {
    const frames = [0, 1, 2, 3].map((f) => posedUnitImage(spec(KIND.HUMAN, 0, ROLE.BURN, f)));
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(diff(frames[i], frames[j])).toBeGreaterThan(0);
  });

  it('have a different key for every kind, role and frame of a unit, however many there are', () => {
    const keys = new Set<number>();
    let n = 0;
    for (let kind = 0; kind < 60; kind += 7) for (let role = 0; role < 16; role++) for (let frame = 0; frame < 6; frame++) for (let look = 0; look < 256; look += 85) {
      keys.add(unitKey(kind, 1, 2, role, look, 8, frame, 63));
      n++;
    }
    expect(keys.size).toBe(n);
  });
});

// a finished 2x2 building, as the game makes one: four pieces in the plan, one for each tile, and the building on every tile
function build(w: World, kd: Kingdom, t: number, x: number, y: number): void {
  for (let p = 0; p < 4; p++) {
    const px = x + (p & 1);
    const py = y + (p >> 1);
    kd.plan.push({ t, v: p, x: px, y: py, w: 0, s: 0, work: 1, st: 2, stage: 0, gen: false });
    w.bld[py * 64 + px] = t;
  }
}

// a village with a house and a tavern and six people, and one of them who holds no office, after a short while for the offices to be given out
function village(): { w: World; i: number } {
  const w = flatWorld(64, 3);
  setLaws(w, { routines: true });
  const kd = createKingdom(w, KIND.HUMAN, 20, 20);
  kd.food = 500;
  build(w, kd, B.HOUSE, 24, 24);
  build(w, kd, BX.TAVERN, 36, 28);
  for (let k = 0; k < 6; k++) spawnUnit(w, KIND.HUMAN, 30.5 + k, 30.5, kd.id, 20);
  for (let t = 0; t < 30; t++) step(w);
  let i = -1;
  for (let j = 0; j < w.units.count; j++) {
    if (w.units.alive[j] === 1 && w.units.kind[j] < 4 && !isRanked(w, j)) {
      i = j;
      break;
    }
  }
  return { w, i };
}

// sends the person on the routine and runs the game until he is at the place, or for at most this many ticks
function goTo(w: World, i: number, act: number, text: string, ticks: number): boolean {
  w.pathBudget = 14;
  if (!startRoutine(w, i, act)) return false;
  for (let t = 0; t < ticks; t++) {
    step(w);
    if (activityName(w, i) === text) return true;
  }
  return false;
}

describe('the pose of a person in the game', () => {
  it('is drowning in the water, frozen, stunned or burning with the status, and none for animals or on dry land', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 30.5, 30.5, -1, 20);
    const sheep = spawnUnit(w, KIND.SHEEP, 32.5, 30.5, -1, 3);
    expect(poseOf(w, i)).toBe(ROLE.NONE);
    expect(poseOf(w, sheep)).toBe(ROLE.NONE);
    setStatus(w, i, STATUS.BURNING, 100);
    expect(poseOf(w, i)).toBe(ROLE.BURN);
    setStatus(w, i, STATUS.STUNNED, 100);
    expect(poseOf(w, i)).toBe(ROLE.STUNNED);
    setStatus(w, i, STATUS.FROZEN, 100);
    expect(poseOf(w, i)).toBe(ROLE.FROZEN);
    w.type[30 * 64 + 30] = T.OCEAN;
    expect(poseOf(w, i)).toBe(ROLE.DROWN);
    expect(poseOf(w, sheep)).toBe(ROLE.NONE);
  });

  it('keeps the arms of a burning soldier in the picture, but freezes and stuns him like anyone', () => {
    const w = flatWorld(64, 3);
    const i = spawnUnit(w, KIND.HUMAN, 30.5, 30.5, -1, 20);
    soldier[i] = 1;
    setStatus(w, i, STATUS.BURNING, 100);
    expect(poseOf(w, i)).toBe(ROLE.NONE);
    setStatus(w, i, STATUS.FROZEN, 100);
    expect(poseOf(w, i)).toBe(ROLE.FROZEN);
    soldier[i] = 0;
  });

  it('shows a person resting at home as sitting', () => {
    const { w, i } = village();
    expect(i).toBeGreaterThanOrEqual(0);
    expect(goTo(w, i, ACT.REST, 'Resting at home', 900)).toBe(true);
    expect(poseOf(w, i)).toBe(ROLE.REST);
  });

  it('shows a person at the tavern as talking', () => {
    const { w, i } = village();
    expect(i).toBeGreaterThanOrEqual(0);
    expect(goTo(w, i, ACT.SOCIAL, 'Socializing at the tavern', 900)).toBe(true);
    expect(poseOf(w, i)).toBe(ROLE.TALK);
  });
});
