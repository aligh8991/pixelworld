import type { World, Kingdom } from './world';

// WHICH FILE IS WHICH: this file (kingdoms.ts, with an s) is about a KINGDOM as a whole: which villages belong together under one ruler, which village is the capital.
// kingdom.ts (without an s) is about ONE VILLAGE: founding it, its houses and fields, its walls, its people and their births, its economy once a second.
//
// A kingdom is one or more villages under one ruler. In the code a village (type Village, which is the Kingdom type of world.ts, the name it had when a kingdom was always one village)
// has its own wall, streets, army and people. The villages of a kingdom share its number, which is the number of the village the kingdom began with, its first village.
// A village that has no kingdom number of its own belongs to the kingdom of its own number, so a lone village is a kingdom of one.
// This follows WorldBox: the first village is the capital, where the ruler lives; the capital never leaves the kingdom, other villages can.
// Villages of one kingdom never fight each other, are allies of each other, and join each other's wars.
export function kingdomOf(w: World, id: number): number {
  const v = w.kingdoms[id];
  return v && v.kingdomId !== undefined ? v.kingdomId : id;
}

export function sameKingdom(w: World, a: number, b: number): boolean {
  return a !== b && a >= 0 && b >= 0 && !!w.kingdoms[a] && !!w.kingdoms[b] && kingdomOf(w, a) === kingdomOf(w, b);
}

// the villages of the kingdom that this village belongs to, itself included, that are still standing
export function kingdomVillages(w: World, id: number): Kingdom[] {
  const k = kingdomOf(w, id);
  return w.kingdoms.filter((v) => v.alive && kingdomOf(w, v.id) === k);
}

// The capital of a kingdom (given by the kingdom's number): its first village while that stands. When it has fallen, the biggest village that is left becomes the capital;
// -1 when the kingdom has no village at all.
export function capitalOf(w: World, kingdom: number): number {
  const first = w.kingdoms[kingdom];
  if (first && first.alive && kingdomOf(w, kingdom) === kingdom) return kingdom;
  let best = -1;
  for (const v of w.kingdoms) {
    if (v.alive && kingdomOf(w, v.id) === kingdom && (best < 0 || v.pop > w.kingdoms[best].pop)) best = v.id;
  }
  return best;
}
