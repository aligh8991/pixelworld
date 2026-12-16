import { lawsOf } from './laws';
import { rulerOf } from './ruler';
import type { World, Kingdom } from './world';

// Taxes and the ruler's mark on the economy. All of it only works while the rulers law is on.
// A kingdom's tax level is low, normal or high. Left alone, a kind ruler taxes lightly, a greedy one heavily and everyone else normally; the player can order a level instead.
// Each second the people pay food, wood and stone worth 0.003 per person per level. Low taxes make people prouder (+3 popularity), high taxes angrier (-3).
// A wise ruler adds food (0.004 per person per second), an industrious one wood (0.003) and stone (0.002).
export const TAX_NAMES = ['Low', 'Normal', 'High'];
export const TAX_RATE = 0.003;
export const WISE_FOOD = 0.004;
export const BUILDER_WOOD = 0.003;
export const BUILDER_STONE = 0.002;

const orders = new WeakMap<World, Map<number, number>>();

function ordersOf(w: World): Map<number, number> {
  let m = orders.get(w);
  if (!m) {
    m = new Map<number, number>();
    orders.set(w, m);
  }
  return m;
}

// 0 low, 1 normal, 2 high
export function taxLevel(w: World, kd: Kingdom): number {
  const ordered = ordersOf(w).get(kd.id);
  if (ordered !== undefined) return ordered;
  const r = rulerOf(w, kd.id);
  if (r && r.trait === 'greedy') return 2;
  if (r && r.trait === 'kind') return 0;
  return 1;
}

// the player orders the next tax level: low, normal, high, and then back to leaving it to the ruler
export function cycleTax(w: World, id: number): void {
  const m = ordersOf(w);
  const cur = m.get(id);
  if (cur === undefined) m.set(id, 0);
  else if (cur >= 2) m.delete(id);
  else m.set(id, cur + 1);
}

export function taxLine(w: World, kd: Kingdom): string {
  if (!lawsOf(w).rulers) return '';
  const own = ordersOf(w).has(kd.id);
  return 'Taxes: ' + TAX_NAMES[taxLevel(w, kd)] + (own ? ' (your order)' : ' (left to the ruler)');
}

// Collects the taxes and the ruler's gifts for this second and returns the change in popularity.
export function courtEffects(w: World, kd: Kingdom): number {
  const rate = taxLevel(w, kd);
  const income = kd.pop * TAX_RATE * rate;
  kd.food += income;
  kd.wood += income;
  kd.stone += income;
  const r = rulerOf(w, kd.id);
  if (r && r.trait === 'wise') kd.food += kd.pop * WISE_FOOD;
  if (r && r.trait === 'industrious') {
    kd.wood += kd.pop * BUILDER_WOOD;
    kd.stone += kd.pop * BUILDER_STONE;
  }
  return (1 - rate) * 3;
}

// the tax orders as a list of [kingdom, level]
export function exportOrders(w: World): number[][] {
  const out: number[][] = [];
  ordersOf(w).forEach((level: number, id: number) => out.push([id, level]));
  return out;
}

export function importOrders(w: World, list: number[][]): void {
  const m = ordersOf(w);
  m.clear();
  for (const p of list) m.set(p[0], p[1]);
}
