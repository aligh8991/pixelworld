// The creatures of the game, one entry for each kind, in the order of the numbers of KIND in constants.ts (a test keeps the two in step).
// Everything that differs from one kind to another is here: what it is called, whether it is a person, an animal or a boat, and its stats.
// The arrays of the stats in constants.ts (KIND_SPEED and the others) are made from this table.
export type Category = 'person' | 'animal' | 'boat';

export interface Creature {
  // the name of the kind in KIND
  key: string;
  name: string;
  plural: string;
  category: Category;
  // tiles a second
  speed: number;
  hp: number;
  // damage a second
  damage: number;
  // hunger a second (0: never hungry)
  hunger: number;
}

export const CREATURES: Creature[] = [
  { key: 'HUMAN', name: 'Human', plural: 'Humans', category: 'person', speed: 1.8, hp: 30, damage: 2.5, hunger: 1.5 },
  { key: 'ELF', name: 'Elf', plural: 'Elves', category: 'person', speed: 2.0, hp: 28, damage: 3, hunger: 1.5 },
  { key: 'ORC', name: 'Orc', plural: 'Orcs', category: 'person', speed: 1.9, hp: 45, damage: 4.5, hunger: 1.2 },
  { key: 'DWARF', name: 'Dwarf', plural: 'Dwarves', category: 'person', speed: 1.5, hp: 36, damage: 3.5, hunger: 1.5 },
  { key: 'SHEEP', name: 'Sheep', plural: 'Sheep', category: 'animal', speed: 1.0, hp: 14, damage: 0, hunger: 0 },
  { key: 'WOLF', name: 'Wolf', plural: 'Wolves', category: 'animal', speed: 2.6, hp: 28, damage: 6, hunger: 0.8 },
  { key: 'BEAR', name: 'Bear', plural: 'Bears', category: 'animal', speed: 1.9, hp: 70, damage: 9, hunger: 0.5 },
  { key: 'FISHBOAT', name: 'Fishing boat', plural: 'Fishing boats', category: 'boat', speed: 2.2, hp: 40, damage: 0, hunger: 0 },
  { key: 'TRADESHIP', name: 'Trade ship', plural: 'Trade ships', category: 'boat', speed: 1.9, hp: 60, damage: 0, hunger: 0 },
  { key: 'TRANSPORT', name: 'Transport ship', plural: 'Transport ships', category: 'boat', speed: 1.7, hp: 80, damage: 0, hunger: 0 },
];

const PERSON = new Uint8Array(CREATURES.length);
const ANIMAL = new Uint8Array(CREATURES.length);
const BOAT = new Uint8Array(CREATURES.length);
CREATURES.forEach((c, i) => {
  if (c.category === 'person') PERSON[i] = 1;
  else if (c.category === 'animal') ANIMAL[i] = 1;
  else BOAT[i] = 1;
});

// a human, an elf, an orc or a dwarf: someone with a name, a family, a job and a village
export function isPerson(kind: number): boolean {
  return PERSON[kind] === 1;
}

// a creature of the wild: it grazes, hunts and wanders, and belongs to no village
export function isAnimal(kind: number): boolean {
  return ANIMAL[kind] === 1;
}

// a ship of any kind
export function isBoat(kind: number): boolean {
  return BOAT[kind] === 1;
}
