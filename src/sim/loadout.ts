import type { World } from './world';

// What the god has handed to a person: a weapon (1 sword, 2 spear, 3 bow, 4 mace, 5 crossbow; see WEAPON in shared/look.ts) and a metal (0 wood, 1 copper, 2 iron).
// A person who has none of it carries what their look and their kingdom's metal say (see arms.ts and gear.ts). It is kept by the number of the person, so it stays with them and is saved with the world (see extras.ts).
// A weapon of 0 means no weapon was given, and a metal of -1 means no metal was given.
interface Loadout {
  weapon: number;
  metal: number;
}

const loadouts = new WeakMap<World, Map<number, Loadout>>();

function mapOf(w: World): Map<number, Loadout> {
  let m = loadouts.get(w);
  if (!m) {
    m = new Map<number, Loadout>();
    loadouts.set(w, m);
  }
  return m;
}

// what was given to the person in this place of the list, or null
export function loadoutOf(w: World, i: number): Loadout | null {
  const m = mapOf(w);
  if (m.size === 0) return null;
  return m.get(w.units.pid[i]) || null;
}

function entry(w: World, i: number): Loadout {
  const m = mapOf(w);
  const pid = w.units.pid[i];
  let e = m.get(pid);
  if (!e) {
    e = { weapon: 0, metal: -1 };
    m.set(pid, e);
  }
  return e;
}

export function giveWeapon(w: World, i: number, weapon: number): void {
  if (w.units.pid[i] > 0 && weapon >= 1 && weapon <= 5) entry(w, i).weapon = weapon;
}

export function giveMetal(w: World, i: number, metal: number): void {
  if (w.units.pid[i] > 0 && metal >= 0 && metal <= 2) entry(w, i).metal = metal;
}

export function clearLoadout(w: World, i: number): void {
  mapOf(w).delete(w.units.pid[i]);
}

// [person number, weapon, metal] of every living person who was given something; the records of the dead are let go
export function exportLoadouts(w: World): number[][] {
  const alive = new Set<number>();
  const u = w.units;
  for (let i = 0; i < u.count; i++) if (u.alive[i] === 1 && u.kind[i] < 4) alive.add(u.pid[i]);
  const out: number[][] = [];
  mapOf(w).forEach((e, pid) => {
    if (alive.has(pid)) out.push([pid, e.weapon, e.metal]);
  });
  return out;
}

export function importLoadouts(w: World, list: number[][]): void {
  const m = mapOf(w);
  m.clear();
  for (const r of list) m.set(r[0], { weapon: r[1], metal: r[2] });
}
