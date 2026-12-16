// The kinds of swing in a fight, and how long each takes in milliseconds. The units swing their arms (see unitLayer.ts) and the fight effects flash where the swing lands (see combatFx.ts)
// by the same clock, so the two always agree.
export const SWORD = 0;
export const CLAW = 1;
export const FIST = 2;
export const SWING_MS = [420, 300, 500];

// animals claw, soldiers use swords and everyone else fights with fists
export function swingKindOf(kind: number, soldier: boolean): number {
  if (kind >= 4) return CLAW;
  return soldier ? SWORD : FIST;
}

// where a unit is in its swing, in milliseconds since the swing began; each unit is a little out of step with the others
export function swingPhase(now: number, id: number, period: number): number {
  return (now + id * 137) % period;
}
