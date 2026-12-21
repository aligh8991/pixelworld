import { KIND_HP } from '../shared/constants';
import { TRAIT_COUNT, GENE_COUNT } from '../shared/traits';
import type { EditOp } from '../shared/protocol';
import { pushEvent } from './world';
import type { World } from './world';
import { killUnit } from './units';
import { cycleTax } from './court';
import { playerWar, playerPeace, playerAlly, playerUnally, startRebellion } from './politics';
import { addKnowledge, TEACH_AMOUNT } from './knowledge';
import { giveTrait, geneLevel, setGene, modsOf } from './traits';
import { giveWeapon, giveMetal, clearLoadout } from './loadout';

export const MAX_NAME = 24;
// the lifespan editor changes how long a person may live by twenty years at a time, between 20 and 200 years
export const GENE_STEP = 20;
export const MIN_LIFESPAN = 20;
export const MAX_LIFESPAN = 200;

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

// the player changes one person or animal: heal and feed them, make them older or younger by ten years, change how long they may live, or smite them
export function editUnit(w: World, id: number, op: EditOp): void {
  const u = w.units;
  if (id < 0 || id >= u.count || u.alive[id] === 0) return;
  if (op === 'heal') {
    u.hp[id] = KIND_HP[u.kind[id]];
    u.hunger[id] = 0;
  } else if (op === 'feed') {
    u.hunger[id] = 0;
  } else if (op === 'older') {
    u.age[id] = Math.min(u.maxAge[id] - 1, u.age[id] + 10);
  } else if (op === 'younger') {
    u.age[id] = Math.max(0, u.age[id] - 10);
  } else if (op === 'longer') {
    u.maxAge[id] = Math.min(MAX_LIFESPAN, u.maxAge[id] + GENE_STEP);
  } else if (op === 'shorter') {
    u.maxAge[id] = Math.max(MIN_LIFESPAN, u.age[id] + 1, u.maxAge[id] - GENE_STEP);
  } else if (op === 'smite') {
    killUnit(w, id, 'smitten');
  }
}

// Runs a change to a person's traits or genes and lets their lifespan follow it, the same way a child's does (see inheritFrom in traits.ts):
// the lifespan they had is scaled by how much the lifespan stat has changed, and kept between the limits above and a year more than their age.
function retune(w: World, id: number, change: () => void): void {
  const u = w.units;
  const before = modsOf(w, id).lifespan;
  change();
  const after = modsOf(w, id).lifespan;
  u.maxAge[id] = Math.min(MAX_LIFESPAN, Math.max(MIN_LIFESPAN, u.age[id] + 1, (u.maxAge[id] / before) * after));
}

// The powers over a person's traits and genes: give a trait (a person who holds the opposite trait loses it), take a trait away, or raise or lower a gene by one level (0 to 3).
// The number of the trait or gene comes as text in the name of the order. Only people have traits and genes.
export function editTraits(w: World, id: number, op: EditOp, arg: string | undefined): void {
  const u = w.units;
  if (id < 0 || id >= u.count || u.alive[id] === 0 || u.kind[id] >= 4) return;
  const n = Math.floor(Number(arg));
  if (!isFinite(n) || n < 0) return;
  if (op === 'givetrait' && n < TRAIT_COUNT) {
    retune(w, id, () => {
      giveTrait(w, id, n);
    });
  } else if (op === 'taketrait' && n < TRAIT_COUNT) {
    retune(w, id, () => {
      u.traits[id] &= ~(1 << n);
    });
  } else if ((op === 'geneup' || op === 'genedown') && n < GENE_COUNT) {
    retune(w, id, () => setGene(w, id, n, geneLevel(w, id, n) + (op === 'geneup' ? 1 : -1)));
  }
}

// The powers over a person's equipment: hand them a weapon (1 sword, 2 spear, 3 bow, 4 mace, 5 crossbow) or a metal (0 wood, 1 copper, 2 iron), or take back what was handed to them.
// It is kept for the person (see loadout.ts) and shows, and counts in a fight, whenever they are soldiers. Only people carry anything.
export function editGear(w: World, id: number, op: EditOp, arg: string | undefined): void {
  const u = w.units;
  if (id < 0 || id >= u.count || u.alive[id] === 0 || u.kind[id] >= 4) return;
  if (op === 'gearreset') {
    clearLoadout(w, id);
    return;
  }
  const n = Math.floor(Number(arg));
  if (!isFinite(n)) return;
  if (op === 'setweapon') giveWeapon(w, id, n);
  else if (op === 'setmetal') giveMetal(w, id, n);
}

export function renameKingdom(w: World, id: number, name: string): void {
  const kd = w.kingdoms[id];
  const clean = cleanName(name);
  if (!kd || clean === '' || clean === kd.name) return;
  const old = kd.name;
  kd.name = clean;
  pushEvent(w, 'rename', old + ' is now called ' + clean, kd.cx, kd.cy, id);
}

// the player gives a kingdom food, wood and stone
export function giftKingdom(w: World, id: number): void {
  const kd = w.kingdoms[id];
  if (!kd || !kd.alive) return;
  kd.food += 50;
  kd.wood += 50;
  kd.stone += 30;
}

export function applyEdit(w: World, m: { op: EditOp; unit: number; kingdom: number; name?: string }): void {
  const kd = w.kingdoms[m.kingdom];
  const alive = !!kd && kd.alive;
  if (m.op === 'rename') renameKingdom(w, m.kingdom, m.name || '');
  else if (m.op === 'gift') giftKingdom(w, m.kingdom);
  else if (m.op === 'teach') {
    if (alive) addKnowledge(w, m.kingdom, TEACH_AMOUNT);
  } else if (m.op === 'tax') {
    if (alive) cycleTax(w, m.kingdom);
  } else if (m.op === 'war') playerWar(w, m.kingdom);
  else if (m.op === 'peace') playerPeace(w, m.kingdom);
  else if (m.op === 'ally') playerAlly(w, m.kingdom);
  else if (m.op === 'unally') playerUnally(w, m.kingdom);
  else if (m.op === 'rebel') startRebellion(w, m.kingdom);
  else if (m.op === 'givetrait' || m.op === 'taketrait' || m.op === 'geneup' || m.op === 'genedown') editTraits(w, m.unit, m.op, m.name);
  else if (m.op === 'setweapon' || m.op === 'setmetal' || m.op === 'gearreset') editGear(w, m.unit, m.op, m.name);
  else editUnit(w, m.unit, m.op);
}
