import { describe, it, expect } from 'vitest';
import { T, KIND, B } from '../src/shared/constants';
import { emptyWorld } from '../src/sim/world';
import type { World } from '../src/sim/world';
import { spawnUnit } from '../src/sim/units';
import { updateWar, atWar, declareWar, makePeace } from '../src/sim/war';
import { setAlliance, allied, addOpinion, opinionOf } from '../src/sim/relations';
import { setLaws } from '../src/sim/laws';
import { playerWar, playerPeace, playerAlly, playerUnally, startRebellion, updatePolitics, politicsLines } from '../src/sim/politics';

function kingdom(id: number, x: number, extra: Record<string, number> = {}): any {
  return {
    id,
    name: 'Realm' + id,
    race: 0,
    color: id,
    alive: true,
    cx: x,
    cy: 48,
    food: 0,
    wood: 0,
    stone: 0,
    iron: 0,
    stage: 0,
    stageDone: 0,
    popularity: 50,
    plan: [],
    radii: null,
    ring: [],
    gate: -1,
    workers: [0, 0, 0, 0, 0, 0, 0, 0],
    score: [0, 0, 0, 0, 0, 0, 0, 0],
    pop: 12,
    housing: 12,
    houses: 0,
    farms: 0,
    ...extra,
  };
}

// a green world; updateWar makes the war records belong to it before anything else happens
function world(xs: number[]): World {
  const size = 96;
  const n = size * size;
  const w = emptyWorld(3, size, 'continents', new Uint8Array(n).fill(T.GRASS), new Uint8Array(n), new Uint8Array(n), new Uint8Array(n), new Int16Array(n).fill(-1));
  updateWar(w);
  xs.forEach((x, i) => w.kingdoms.push(kingdom(i, x)));
  return w;
}

describe('war, peace and alliances', () => {
  it('pull allies into a war and end an alliance between enemies', () => {
    const w = world([10, 20, 30]);
    setAlliance(w, 0, 2, true);
    expect(declareWar(w, 0, 1)).toBe(true);
    expect(atWar(0, 1)).toBe(true);
    expect(atWar(2, 1)).toBe(true);
    expect(declareWar(w, 0, 1)).toBe(false);
    expect(declareWar(w, 0, 2)).toBe(true);
    expect(allied(w, 0, 2)).toBe(false);
    expect(makePeace(w, 0, 1)).toBe(true);
    expect(atWar(0, 1)).toBe(false);
    expect(makePeace(w, 0, 1)).toBe(false);
  });

  it('lets the player start wars against the nearest realm and end them', () => {
    const w = world([10, 20, 60]);
    expect(playerWar(w, 0)).toBe(true);
    expect(atWar(0, 1)).toBe(true);
    expect(atWar(0, 2)).toBe(false);
    expect(playerPeace(w, 0)).toBe(1);
    expect(atWar(0, 1)).toBe(false);
    expect(playerPeace(w, 0)).toBe(0);
    expect(w.events[w.events.length - 1].kind).toBe('info');
    expect(playerWar(w, 0)).toBe(true);
    expect(atWar(0, 1)).toBe(true);
  });

  it('lets the player make and end alliances', () => {
    const w = world([10, 20, 60]);
    expect(playerAlly(w, 0)).toBe(true);
    expect(allied(w, 0, 1)).toBe(true);
    expect(politicsLines(w, w.kingdoms[0])).toEqual(['Allies: Realm1']);
    expect(playerAlly(w, 0)).toBe(true);
    expect(allied(w, 0, 2)).toBe(true);
    expect(playerAlly(w, 0)).toBe(false);
    expect(playerUnally(w, 0)).toBe(2);
    expect(allied(w, 0, 1)).toBe(false);
    expect(playerUnally(w, 0)).toBe(0);
    declareWar(w, 0, 1);
    expect(politicsLines(w, w.kingdoms[1])).toEqual(['At war with: Realm0']);
  });
});

describe('politics law', () => {
  it('does nothing while it is off', () => {
    const w = world([10, 20]);
    addOpinion(w, 0, 1, 40);
    w.tick = 100;
    updatePolitics(w);
    expect(allied(w, 0, 1)).toBe(false);
    expect(opinionOf(w, 0, 1)).toBe(40);
  });

  it('makes kingdoms that like each other allies, and parts allies who do not', () => {
    const w = world([10, 20]);
    setLaws(w, { politics: true });
    addOpinion(w, 0, 1, 30);
    w.tick = 100;
    updatePolitics(w);
    expect(allied(w, 0, 1)).toBe(true);
    const v = world([10, 20]);
    setLaws(v, { politics: true });
    setAlliance(v, 0, 1, true);
    addOpinion(v, 0, 1, -10);
    v.tick = 100;
    updatePolitics(v);
    expect(allied(v, 0, 1)).toBe(false);
  });

  it('lets neighbors drift toward dislike', () => {
    const w = world([10, 20]);
    setLaws(w, { politics: true });
    for (let t = 100; t <= 3000; t += 100) {
      w.tick = t;
      updatePolitics(w);
    }
    expect(opinionOf(w, 0, 1)).toBeLessThan(0);
    expect(allied(w, 0, 1)).toBe(false);
  });
});

describe('rebellion', () => {
  function crowd(count: number): World {
    const w = world([48]);
    const n = w.size;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - 48, y - 48) <= 20) w.owner[y * n + x] = 0;
    for (let i = 0; i < count; i++) spawnUnit(w, KIND.HUMAN, 46 + (i % 4), 46 + Math.floor(i / 4), 0, 20);
    w.kingdoms[0].food = 100;
    return w;
  }

  it('splits off a new kingdom at war with the old one', () => {
    const w = crowd(12);
    expect(startRebellion(w, 0)).toBe(true);
    expect(w.kingdoms.length).toBe(2);
    const rebel = w.kingdoms[1];
    expect(rebel.alive).toBe(true);
    expect(w.bld[rebel.cy * w.size + rebel.cx]).toBe(B.CENTER);
    const d = Math.hypot(rebel.cx - 48, rebel.cy - 48);
    expect(d).toBeGreaterThanOrEqual(9);
    expect(d).toBeLessThanOrEqual(16.5);
    let rebels = 0;
    for (let i = 0; i < w.units.count; i++) if (w.units.alive[i] === 1 && w.units.kingdom[i] === 1) rebels++;
    expect(rebels).toBeGreaterThanOrEqual(3);
    expect(atWar(0, 1)).toBe(true);
    expect(w.kingdoms[0].food).toBeCloseTo(65, 5);
    expect(rebel.food).toBeGreaterThan(30);
    expect(w.events.some((e) => e.kind === 'rebel')).toBe(true);
  });

  it('needs enough people', () => {
    const w = crowd(4);
    expect(startRebellion(w, 0)).toBe(false);
    expect(w.kingdoms.length).toBe(1);
    expect(w.events[w.events.length - 1].kind).toBe('info');
  });
});
