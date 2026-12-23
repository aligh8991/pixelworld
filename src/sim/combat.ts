import { DT, ST, BUB, KIND, KIND_DMG } from '../shared/constants';
import { isPerson } from '../shared/creatures';
import { TRAIT } from '../shared/traits';
import { soldier, generalOf, commandBonus } from './war';
import { releaseJob, killUnit } from './units';
import { gainTrait, chanceOf } from './culture';
import { modsOf } from './traits';
import type { World } from './world';

// the one in command takes a third less damage than the soldiers he leads
function guard(w: World, i: number): number {
  const k = w.units.kingdom[i];
  return k >= 0 && generalOf(k) === i ? 0.7 : 1;
}

// how hard a person hits and how much it takes to bring them down, from their traits and genes (see modsOf in traits.ts); animals have neither
function power(w: World, i: number): number {
  return isPerson(w.units.kind[i]) ? modsOf(w, i).damage : 1;
}

function toughness(w: World, i: number): number {
  return isPerson(w.units.kind[i]) ? modsOf(w, i).health : 1;
}

// One round of a fight between a and b, for one tick: both are hurt (the attacker a a little less), and the one who falls dies.
export function hit(w: World, a: number, b: number): void {
  const u = w.units;
  const aPerson = isPerson(u.kind[a]);
  const bPerson = isPerson(u.kind[b]);
  // soldiers hit harder and take less damage; a general and the soldiers near him hit harder still
  const ca = soldier[a] === 1 ? commandBonus(w, a) : 1;
  const cb = soldier[b] === 1 ? commandBonus(w, b) : 1;
  u.hp[b] -= (KIND_DMG[u.kind[a]] * (soldier[a] === 1 ? 2.2 : 1) * (soldier[b] === 1 ? 0.6 : 1) * ca * guard(w, b) * DT * power(w, a)) / toughness(w, b);
  u.hp[a] -= (KIND_DMG[u.kind[b]] * (soldier[b] === 1 ? 2.2 : 1) * (soldier[a] === 1 ? 0.6 : 1) * cb * guard(w, a) * DT * 0.8 * power(w, b)) / toughness(w, a);
  u.bubble[a] = BUB.FIGHT;
  u.bubble[b] = BUB.FIGHT;
  // the attacker turns to face the one it hits
  if (Math.abs(u.x[b] - u.x[a]) > 0.05) u.face[a] = u.x[b] < u.x[a] ? 1 : 0;
  if (bPerson) {
    if (u.state[b] !== ST.FIGHT) releaseJob(w, b);
    u.state[b] = ST.FIGHT;
    u.timer[b] = 0.6;
  } else if (u.state[b] !== ST.FLEE) {
    u.state[b] = ST.FLEE;
    u.timer[b] = 2.5;
    const dx = u.x[b] - u.x[a];
    const dy = u.y[b] - u.y[a];
    const d = Math.max(0.1, Math.hypot(dx, dy));
    u.tx[b] = u.x[b] + (dx / d) * 6;
    u.ty[b] = u.y[b] + (dy / d) * 6;
  }
  if (u.hp[b] <= 0) {
    const cause = u.kind[a] === KIND.WOLF ? 'wolf' : u.kind[a] === KIND.BEAR ? 'bear' : aPerson ? 'war' : 'wounds';
    killUnit(w, b, cause);
    // a person who kills a person in battle may be hardened by it
    if (aPerson && bPerson && chanceOf(w, a, 19, 0.1)) gainTrait(w, a, TRAIT.BRAVE, 'in battle');
    u.hunger[a] = Math.max(0, u.hunger[a] - 60);
    u.state[a] = ST.IDLE;
    u.target[a] = -1;
    u.timer[a] = aPerson ? 0.3 : 3;
  }
}
