import type { World } from './world';
import type { WarView, PlotView } from '../shared/protocol';
import { warList, plotList, armySize, captureOf } from './war';

// ticks in a second of game time
const TICKS_PER_SEC = 10;

// What the Wars page shows: every war going on (the two sides, how long it has lasted, how many each side has lost, how many soldiers it has now,
// and how far each has come in taking the other's village) and every war being plotted (who plots against whom, and how far the plot has come, from 0 to 1).
export function buildWarView(w: World): { wars: WarView[]; plots: PlotView[] } {
  const wars: WarView[] = warList(w).map((x) => ({
    a: x.a,
    b: x.b,
    seconds: Math.max(0, Math.floor((w.tick - x.start) / TICKS_PER_SEC)),
    deadA: x.deadA,
    deadB: x.deadB,
    armyA: armySize(w, x.a),
    armyB: armySize(w, x.b),
    captureAB: captureOf(x.a, x.b),
    captureBA: captureOf(x.b, x.a),
  }));
  const plots: PlotView[] = plotList(w).map((p) => ({
    from: p.from,
    to: p.to,
    progress: Math.max(0, Math.min(1, (w.tick - p.start) / Math.max(1, p.ends - p.start))),
  }));
  return { wars, plots };
}
