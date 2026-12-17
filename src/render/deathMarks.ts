// Where people and animals died a moment ago, in map pixels. The combat effects (combatFx.ts) learn of a death from the simulation, and the unit layer (unitLayer.ts)
// learns that someone left the map. A unit that vanished next to a fresh death mark really died, so it falls over; one that vanished without a mark (it boarded a ship, say) just goes.
const LIFE_MS = 1000;
const marks: { x: number; y: number; t: number }[] = [];

export function markDeath(x: number, y: number): void {
  marks.push({ x, y, t: performance.now() });
  if (marks.length > 200) marks.shift();
}

// true (and the mark is used up) when a death was marked within maxDist pixels of the spot a short time ago
export function takeDeath(x: number, y: number, maxDist: number): boolean {
  const now = performance.now();
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    if (now - m.t > LIFE_MS) {
      marks.splice(i, 1);
      continue;
    }
    if (Math.hypot(m.x - x, m.y - y) <= maxDist) {
      marks.splice(i, 1);
      return true;
    }
  }
  return false;
}
