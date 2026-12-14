export interface PopularityInput {
  foodPerPop: number;
  housed: boolean;
  racialBonus: number;
  starving: boolean;
}

export function calcPopularity(i: PopularityInput): number {
  let p = 50 + i.racialBonus;
  if (i.foodPerPop >= 3) p += 15;
  else if (i.foodPerPop >= 1) p += 5;
  else if (i.foodPerPop < 0.5) p -= 20;
  if (i.starving) p -= 25;
  if (!i.housed) p -= 10;
  return Math.max(0, Math.min(100, Math.round(p)));
}

export function birthInterval(pop: number, popularity: number): number {
  const base = Math.max(3, 14 - pop * 0.25);
  return base * (popularity >= 70 ? 0.8 : 1);
}
