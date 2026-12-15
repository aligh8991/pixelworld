// The seasons. They follow the simulation clock (the tick), so they save and load with the world and need no extra data.
// A season lasts SEASON_TICKS ticks (one minute at normal speed), so a year of seasons is four minutes.
export const SEASON_TICKS = 600;
export const YEAR_TICKS = SEASON_TICKS * 4;
export const SEASON = { SPRING: 0, SUMMER: 1, AUTUMN: 2, WINTER: 3 };
export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

// 0 spring, 1 summer, 2 autumn, 3 winter; every world starts at the beginning of spring
export function seasonOf(tick: number): number {
  return Math.floor((tick % YEAR_TICKS) / SEASON_TICKS);
}

// how far through the current season we are, 0 to 1
export function seasonProgress(tick: number): number {
  return (tick % SEASON_TICKS) / SEASON_TICKS;
}

// A number that changes smoothly through the year: anchors holds its value in the middle of spring, summer, autumn and winter,
// and it moves in a straight line from one to the next, so nothing jumps when a season changes.
export function seasonValue(tick: number, anchors: number[]): number {
  const pos = (tick % YEAR_TICKS) / SEASON_TICKS;
  let u = pos - 0.5;
  if (u < 0) u += 4;
  const a = Math.floor(u);
  const f = u - a;
  const from = anchors[a % 4];
  const to = anchors[(a + 1) % 4];
  return from + (to - from) * f;
}

// What the seasons do to the world (spring, summer, autumn, winter). Trees and animals average exactly 1 over a year. Crops average
// a little more than 1, because a village throws away the food it cannot store in summer, so a plain average of 1 would leave it
// short of food every winter.
export const TREE_GROWTH = [1.6, 1.2, 0.8, 0.4];
export const CROP_YIELD = [1.1, 1.3, 1.3, 0.8];
export const BREEDING = [1.6, 1.2, 0.8, 0.4];
// how many flowers and grass tufts show
export const BLOOM = [1, 1, 0.45, 0];

// the colors the land is multiplied with, at the middle of each season
const TINT_R = [0xf0, 0xff, 0xff, 0xd2];
const TINT_G = [0xff, 0xff, 0xe3, 0xe0];
const TINT_B = [0xe8, 0xff, 0xc2, 0xf2];

export function seasonTint(tick: number): number {
  const r = Math.round(seasonValue(tick, TINT_R));
  const g = Math.round(seasonValue(tick, TINT_G));
  const b = Math.round(seasonValue(tick, TINT_B));
  return (r << 16) | (g << 8) | b;
}

// how much snow, falling leaves and blossom petals fill the air (0 to 1); they build up slowly into their season
export function snowAt(tick: number): number {
  const v = seasonValue(tick, [0, 0, 0, 1]);
  return v * v;
}

export function leavesAt(tick: number): number {
  const v = seasonValue(tick, [0, 0, 1, 0]);
  return v * v;
}

export function petalsAt(tick: number): number {
  const v = seasonValue(tick, [1, 0, 0, 0]);
  return v * v;
}
