import type { World } from './world';

// The chronicle: the story of the world, kept short so a long game does not grow it without end.
// The latest 400 entries are kept, and a second list of 100 milestones (rulers, the stages of castles, wars and peace) that the flood of small events cannot push out.
// Both lists drop their oldest entry when they are full. It is saved with the world (see extras.ts). The Life Log of a person is taken from it, by person number.
export interface Entry {
  tick: number;
  kind: string;
  text: string;
  // the village the event belongs to, or -1
  kingdom: number;
  // the numbers of the people it is about (see Units.pid in world.ts), or 0
  a: number;
  b: number;
}

export const RECENT_MAX = 400;
export const MILESTONE_MAX = 100;

// the kinds of event (see pushEvent in world.ts) that go in the list of milestones
const MILESTONES = new Set(['ruler', 'stage', 'war', 'peace', 'kingdom', 'alliance', 'rebel']);

interface Book {
  recent: Entry[];
  milestones: Entry[];
}

const books = new WeakMap<World, Book>();

function bookOf(w: World): Book {
  let b = books.get(w);
  if (!b) {
    b = { recent: [], milestones: [] };
    books.set(w, b);
  }
  return b;
}

// Adds an entry. Without milestone given, the kind of the event decides.
export function record(w: World, kind: string, text: string, kingdom: number, a: number, b: number, milestone?: boolean): void {
  const book = bookOf(w);
  const isMilestone = milestone === undefined ? MILESTONES.has(kind) : milestone;
  const list = isMilestone ? book.milestones : book.recent;
  list.push({ tick: w.tick, kind, text, kingdom, a, b });
  const max = isMilestone ? MILESTONE_MAX : RECENT_MAX;
  if (list.length > max) list.splice(0, list.length - max);
}

// everything that is kept, oldest first
export function chronicleOf(w: World): Entry[] {
  const book = bookOf(w);
  return book.recent.concat(book.milestones).sort((x, y) => x.tick - y.tick);
}

// [tick, kind, text, village, a, b, milestone as 1 or 0]
export function exportChronicle(w: World): (string | number)[][] {
  const book = bookOf(w);
  const out: (string | number)[][] = [];
  for (const e of book.recent) out.push([e.tick, e.kind, e.text, e.kingdom, e.a, e.b, 0]);
  for (const e of book.milestones) out.push([e.tick, e.kind, e.text, e.kingdom, e.a, e.b, 1]);
  return out;
}

export function importChronicle(w: World, rows: (string | number)[][]): void {
  const book: Book = { recent: [], milestones: [] };
  for (const r of rows) {
    const e: Entry = { tick: r[0] as number, kind: r[1] as string, text: r[2] as string, kingdom: r[3] as number, a: r[4] as number, b: r[5] as number };
    (r[6] === 1 ? book.milestones : book.recent).push(e);
  }
  books.set(w, book);
}
