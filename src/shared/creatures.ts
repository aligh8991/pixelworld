// The creatures of the game, one entry for each kind, in the order of the numbers of KIND in constants.ts (a test keeps the two in step).
// Everything that differs from one kind to another is here: what it is called, whether it is a person, an animal or a boat, where it moves, its stats, and how an animal lives.
// The arrays of the stats in constants.ts (KIND_SPEED and the others) are made from this table. The animals come together, after the people and before the ships.
export type Category = 'person' | 'animal' | 'boat';

// where a creature moves: on the land, in the water, or in the air over both (see enters in habitat.ts)
export type Domain = 'land' | 'water' | 'air';

export interface Creature {
  // the name of the kind in KIND
  key: string;
  name: string;
  plural: string;
  category: Category;
  domain: Domain;
  // tiles a second
  speed: number;
  hp: number;
  // damage a second
  damage: number;
  // hunger a second (0: never hungry)
  hunger: number;
  // a predator is hungry, hunts whatever is not a predator, and breeds only when it is fed
  predator: boolean;
  // the chance every half second that an animal that is alone enough has young (0: it does not breed by itself)
  breed: number;
  // how many of its kind within six tiles stop it from breeding (its herd is full)
  crowd: number;
  // how many of its kind there can be in the whole world before it stops breeding (0: no limit); the oceans and the skies are big, and the units of the world are not many
  cap: number;
  // the names an animal of this kind is given (people have names of their race, see culture.ts)
  names: string[];
}

const NONE: string[] = [];

export const CREATURES: Creature[] = [
  { key: 'HUMAN', name: 'Human', plural: 'Humans', category: 'person', domain: 'land', speed: 1.8, hp: 30, damage: 2.5, hunger: 1.5, predator: false, breed: 0, crowd: 0, cap: 0, names: NONE },
  { key: 'ELF', name: 'Elf', plural: 'Elves', category: 'person', domain: 'land', speed: 2.0, hp: 28, damage: 3, hunger: 1.5, predator: false, breed: 0, crowd: 0, cap: 0, names: NONE },
  { key: 'ORC', name: 'Orc', plural: 'Orcs', category: 'person', domain: 'land', speed: 1.9, hp: 45, damage: 4.5, hunger: 1.2, predator: false, breed: 0, crowd: 0, cap: 0, names: NONE },
  { key: 'DWARF', name: 'Dwarf', plural: 'Dwarves', category: 'person', domain: 'land', speed: 1.5, hp: 36, damage: 3.5, hunger: 1.5, predator: false, breed: 0, crowd: 0, cap: 0, names: NONE },
  { key: 'SHEEP', name: 'Sheep', plural: 'Sheep', category: 'animal', domain: 'land', speed: 1.0, hp: 14, damage: 0, hunger: 0, predator: false, breed: 0.02, crowd: 8, cap: 0, names: ['Woolly', 'Daisy', 'Clover', 'Biscuit', 'Puff', 'Maple', 'Nibbles', 'Fleece'] },
  { key: 'WOLF', name: 'Wolf', plural: 'Wolves', category: 'animal', domain: 'land', speed: 2.6, hp: 28, damage: 6, hunger: 0.8, predator: true, breed: 0.01, crowd: 3, cap: 0, names: ['Fang', 'Shadow', 'Ash', 'Storm', 'Ember', 'Gale', 'Howl', 'Flint'] },
  { key: 'BEAR', name: 'Bear', plural: 'Bears', category: 'animal', domain: 'land', speed: 1.9, hp: 70, damage: 9, hunger: 0.5, predator: true, breed: 0.01, crowd: 3, cap: 0, names: ['Bruno', 'Moss', 'Bramble', 'Grizz', 'Honey', 'Boulder', 'Thistle', 'Rumble'] },
  { key: 'DEER', name: 'Deer', plural: 'Deer', category: 'animal', domain: 'land', speed: 2.4, hp: 24, damage: 2, hunger: 0, predator: false, breed: 0.015, crowd: 6, cap: 110, names: ['Fawn', 'Doe', 'Aspen', 'Hazel', 'Willow', 'Russet', 'Birch', 'Dapple'] },
  { key: 'BOAR', name: 'Boar', plural: 'Boars', category: 'animal', domain: 'land', speed: 1.8, hp: 45, damage: 4, hunger: 0, predator: false, breed: 0.012, crowd: 4, cap: 70, names: ['Tusk', 'Bristle', 'Hogg', 'Truffle', 'Grunt', 'Burr', 'Mud', 'Ironback'] },
  { key: 'HORSE', name: 'Horse', plural: 'Horses', category: 'animal', domain: 'land', speed: 2.8, hp: 40, damage: 3, hunger: 0, predator: false, breed: 0.01, crowd: 4, cap: 70, names: ['Comet', 'Ranger', 'Pepper', 'Stormy', 'Maple', 'Bolt', 'Willow', 'Ember'] },
  { key: 'FISH', name: 'Fish', plural: 'Fish', category: 'animal', domain: 'water', speed: 1.6, hp: 6, damage: 0, hunger: 0, predator: false, breed: 0.02, crowd: 10, cap: 140, names: ['Finn', 'Splash', 'Marlin', 'Bubbles', 'Scale', 'Dart', 'Coral', 'Ripple'] },
  { key: 'BIRD', name: 'Bird', plural: 'Birds', category: 'animal', domain: 'air', speed: 3.0, hp: 5, damage: 0, hunger: 0, predator: false, breed: 0.015, crowd: 6, cap: 90, names: ['Robin', 'Wren', 'Finch', 'Sparrow', 'Jay', 'Lark', 'Pip', 'Dove'] },
  { key: 'FISHBOAT', name: 'Fishing boat', plural: 'Fishing boats', category: 'boat', domain: 'water', speed: 2.2, hp: 40, damage: 0, hunger: 0, predator: false, breed: 0, crowd: 0, cap: 0, names: NONE },
  { key: 'TRADESHIP', name: 'Trade ship', plural: 'Trade ships', category: 'boat', domain: 'water', speed: 1.9, hp: 60, damage: 0, hunger: 0, predator: false, breed: 0, crowd: 0, cap: 0, names: NONE },
  { key: 'TRANSPORT', name: 'Transport ship', plural: 'Transport ships', category: 'boat', domain: 'water', speed: 1.7, hp: 80, damage: 0, hunger: 0, predator: false, breed: 0, crowd: 0, cap: 0, names: NONE },
];

// the numbers of the domains, for the lists below and for the code that tells them apart
export const DOMAIN = { LAND: 0, WATER: 1, AIR: 2 };

const PERSON = new Uint8Array(CREATURES.length);
const ANIMAL = new Uint8Array(CREATURES.length);
const BOAT = new Uint8Array(CREATURES.length);
const PREDATOR = new Uint8Array(CREATURES.length);
const DOMAINS = new Uint8Array(CREATURES.length);
CREATURES.forEach((c, i) => {
  if (c.category === 'person') PERSON[i] = 1;
  else if (c.category === 'animal') ANIMAL[i] = 1;
  else BOAT[i] = 1;
  if (c.predator) PREDATOR[i] = 1;
  DOMAINS[i] = c.domain === 'land' ? DOMAIN.LAND : c.domain === 'water' ? DOMAIN.WATER : DOMAIN.AIR;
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

// an animal that hunts (see Creature.predator)
export function isPredator(kind: number): boolean {
  return PREDATOR[kind] === 1;
}

// where the creature moves: DOMAIN.LAND, DOMAIN.WATER or DOMAIN.AIR
export function domainOf(kind: number): number {
  return DOMAINS[kind];
}

// the kinds the god can place with the spawn tool, in the order of the table: every person and every animal (the ships belong to the kingdoms and are built by them)
export function spawnableKinds(): number[] {
  const out: number[] = [];
  for (let k = 0; k < CREATURES.length; k++) if (!isBoat(k)) out.push(k);
  return out;
}
