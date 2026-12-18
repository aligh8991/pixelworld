import type { World, Kingdom } from './world';

// A kingdom of several villages and cities. Every village or city is a settlement with its own wall, streets and people (a Kingdom in the code),
// and the settlements of one kingdom share a realm: the realm is the number of the settlement the kingdom began with. A settlement that has no realm of its own
// belongs to the realm of its own number, so a lone village is a realm of one. Settlements of one realm never fight each other, are allies of each other, and join each other's wars.
export function realmOf(w: World, id: number): number {
  const k = w.kingdoms[id];
  return k && k.realm !== undefined ? k.realm : id;
}

export function sameRealm(w: World, a: number, b: number): boolean {
  return a !== b && a >= 0 && b >= 0 && !!w.kingdoms[a] && !!w.kingdoms[b] && realmOf(w, a) === realmOf(w, b);
}

// the settlements of the realm that this settlement belongs to, itself included, that are still standing
export function realmMembers(w: World, id: number): Kingdom[] {
  const r = realmOf(w, id);
  return w.kingdoms.filter((k) => k.alive && realmOf(w, k.id) === r);
}
