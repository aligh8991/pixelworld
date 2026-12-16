import { KIND_HP } from '../shared/constants';
import type { EditOp } from '../shared/protocol';
import { pushEvent } from './world';
import type { World } from './world';
import { killUnit } from './units';
import { cycleTax } from './court';
import { playerWar, playerPeace, playerAlly, playerUnally, startRebellion } from './politics';

export const MAX_NAME = 24;

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

// the player changes one person or animal: heal and feed them, make them older or younger by ten years, or smite them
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
  } else if (op === 'smite') {
    killUnit(w, id, 'smitten');
  }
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
  else if (m.op === 'tax') {
    if (alive) cycleTax(w, m.kingdom);
  } else if (m.op === 'war') playerWar(w, m.kingdom);
  else if (m.op === 'peace') playerPeace(w, m.kingdom);
  else if (m.op === 'ally') playerAlly(w, m.kingdom);
  else if (m.op === 'unally') playerUnally(w, m.kingdom);
  else if (m.op === 'rebel') startRebellion(w, m.kingdom);
  else editUnit(w, m.unit, m.op);
}
