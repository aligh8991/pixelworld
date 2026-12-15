// Hard limits that keep the simulation fast enough for a phone. They are in one place so the numbers are easy to find and change.

// the most wild animals (sheep, wolves and bears together) a world of this size keeps; people and ships have their own limits
export function animalCap(size: number): number {
  return Math.min(900, Math.floor((size * size) / 40));
}
