import type { TerrainStyle } from './constants';

// road is the road layer (0 none, 1 dirt, 2 stone); tiles from older code and tests have none
export interface TileArrays {
  size: number;
  type: Uint8Array;
  res: Uint8Array;
  bld: Uint8Array;
  bvar: Uint8Array;
  owner: Int16Array;
  road?: Uint8Array;
}

export interface GameEvent {
  tick: number;
  year: number;
  kind: string;
  text: string;
  x: number;
  y: number;
  kingdom: number;
}

// One village (the list is called kingdoms from the time when a kingdom was always one village). army is the number of soldiers it has right now.
// The fields from kingdom on are added by sim/kingdomView.ts, and a list from older code or a test has none of them:
// kingdom is the number of the kingdom the village belongs to, capital whether it is the capital, parent the village that founded it, houses and farms what it has built,
// mayor the name of its mayor, ruler the title and name of the ruler of its kingdom (rulerTrait the trait and rulerUnit the number of the person, to ask about them), loyalty how loyal it is to its kingdom (not for a capital),
// and limit, for a capital, how many villages the kingdom may have.
export interface KingdomInfo {
  id: number;
  name: string;
  race: number;
  color: number;
  alive: boolean;
  pop: number;
  housing: number;
  wealth: number;
  popularity: number;
  stage: number;
  stageDone: number;
  food: number;
  wood: number;
  stone: number;
  x: number;
  y: number;
  army?: number;
  kingdom?: number;
  capital?: boolean;
  parent?: number;
  houses?: number;
  farms?: number;
  mayor?: string;
  ruler?: string;
  rulerTrait?: string;
  rulerUnit?: number;
  loyalty?: number;
  limit?: number;
}

// A war going on, for the Wars page: the two kingdoms (a has the lower number), how many seconds it has lasted, how many each side has lost,
// how many soldiers each has now, and how far each has come in taking the other's village (captureAB is a taking b's, from 0 to 100).
export interface WarView {
  a: number;
  b: number;
  seconds: number;
  deadA: number;
  deadB: number;
  armyA: number;
  armyB: number;
  captureAB: number;
  captureBA: number;
}

// a war being plotted: who plots against whom, and how far the plot has come (0 to 1)
export interface PlotView {
  from: number;
  to: number;
  progress: number;
}

// wars and plots come with the stats; a frame without them (older code, tests) simply has none
export interface Stats {
  year: number;
  persons: number;
  animals: number;
  kingdoms: number;
  list: KingdomInfo[];
  wars?: WarView[];
  plots?: PlotView[];
}

// flags: bit 0 faces left, bit 1 is moving, bit 2 is working, bit 3 is a general, bit 4 is the ruler of a kingdom, bit 5 is the mayor of a village
// gear: what each person carries and wears besides the tool of the job (see WEAPON in look.ts); a frame without it (older code, tests) shows none
export interface UnitFrame {
  n: number;
  id: Int32Array;
  x: Float32Array;
  y: Float32Array;
  kind: Uint8Array;
  kingdom: Int16Array;
  bubble: Uint8Array;
  flags: Uint8Array;
  sex: Uint8Array;
  look: Uint8Array;
  stage: Uint8Array;
  role: Uint8Array;
  gear?: Uint8Array;
}

// What the creature window shows about a person or an animal: how to draw the portrait (kind, sex, stage, role, gear, look and the kingdom colour, 8 for none),
// and the numbers: age and lifespan in years, health, hunger in per cent, damage per second, armour in per cent and speed in tiles per second.
// For a person, traits is the list of the numbers of its traits and genes the level (0 to 3) of each of the eight genes (see shared/traits.ts);
// founder says that they were rolled by the world (a person the god placed, or from an old save) and not inherited. An animal has none of the three.
// task is what they are doing now, in a word or two; for a person, mood is how happy they are (0 to 100) and moodWord says it in a word.
export interface UnitView {
  kind: number;
  sex: number;
  stage: number;
  role: number;
  gear?: number;
  look: number;
  color: number;
  age: number;
  maxAge: number;
  hp: number;
  maxHp: number;
  hunger: number;
  damage: number;
  armor: number;
  speed: number;
  soldier: boolean;
  general: boolean;
  king: boolean;
  fighting: boolean;
  traits?: number[];
  genes?: number[];
  founder?: boolean;
  task?: string;
  mood?: number;
  moodWord?: string;
}

// unit is the id of the person or animal that was inspected, or -1 when it was a building or a ship; view is there only for a person or an animal;
// building is the building number when a building was inspected. Plain land is not inspected at all.
export interface InspectInfo {
  title: string;
  lines: string[];
  x: number;
  y: number;
  kingdom: number;
  unit: number;
  view?: UnitView;
  building?: number;
}

// extras (save version 2 and later) holds what the world remembers besides its land, units and kingdoms: relations, wars, rulers, families, knowledge, roads and more (see sim/extras.ts)
export interface SaveData {
  version: number;
  seed: number;
  size: number;
  style: TerrainStyle;
  tick: number;
  rngState: number;
  type: Uint8Array;
  res: Uint8Array;
  bld: Uint8Array;
  bvar: Uint8Array;
  owner: Int16Array;
  units: Record<string, any>;
  kingdoms: any[];
  extras?: Record<string, any>;
}

export interface SaveMeta {
  slot: string;
  savedAt: number;
  seed: number;
  size: number;
  year: number;
  pop: number;
  kingdoms: number;
}

// The options of a new world. Every one is left out for the usual world.
// land: how much of the map is land, as a multiple of the usual amount (0.7 less, 1.3 more); ores: 0 none, 1 usual, 2 rich; animals: 0 none, 1 usual, 2 many;
// blank: start from an empty ocean or an empty meadow to paint a map from scratch
export interface GenOptions {
  land?: number;
  ores?: number;
  animals?: number;
  blank?: 'none' | 'ocean' | 'grass';
}

// The world laws the player can switch on and off: whether fire spreads, whether weather changes the land and the farms, whether disasters hurt people and animals,
// whether rulers and taxes shape a kingdom's economy, whether kingdoms make alliances, nurse rivalries and rebel on their own,
// and whether a kingdom's culture, faith and knowledge matter.
// The laws after those are all there is to it when they are left out of an order or a save: a law that is not named counts as on (see lawOn in sim/laws.ts), except disasters, routines, hunting, fishing and crafting, which count as off.
// wars: kingdoms plot and declare wars on their own; conquest: a besieged village can fall and be taken; raids: soldiers in enemy land knock down buildings;
// expansion: villages send settlers to found new villages; breakaway: unhappy villages leave their kingdom; wanderers: restless people leave their village for good;
// aging: grown people and animals grow old and die of old age; births: children are born; hunger: people and animals go hungry and starve;
// disasters: now and then a meteor, an earthquake or a fire strikes the land by itself; routines: villagers on a stroll may rest at home, talk at the tavern or pray at the temple (see sim/daily.ts);
// hunting: villagers on a stroll may hunt the sheep of a herd near the village; fishing: villagers on a stroll may fish from a shore near the village;
// crafting: villagers on a stroll may forge iron or copper kit for soldiers at the smithy (see sim/daily.ts).
export interface Laws {
  fire: boolean;
  weather: boolean;
  harm: boolean;
  rulers: boolean;
  politics: boolean;
  culture: boolean;
  wars?: boolean;
  conquest?: boolean;
  raids?: boolean;
  expansion?: boolean;
  breakaway?: boolean;
  wanderers?: boolean;
  aging?: boolean;
  births?: boolean;
  hunger?: boolean;
  disasters?: boolean;
  routines?: boolean;
  hunting?: boolean;
  fishing?: boolean;
  crafting?: boolean;
}

// tax: cycles a kingdom's tax level through your orders (low, normal, high) and back to leaving it to its ruler
// war, peace, ally, unally and rebel act on the nearest other kingdom (see politics.ts), or, for rebel, split the kingdom itself
// longer and shorter change how long a person may live (the lifespan gene); teach gives a kingdom 30 points of knowledge
// givetrait and taketrait give or take away the trait whose number is in the name of the order; geneup and genedown raise or lower the gene whose number is in the name (see editTraits in sim/edit.ts)
// setweapon hands a person the weapon whose number is in the name (1 to 5), setmetal the metal (0 to 2), and gearreset takes back what was handed (see editGear in sim/edit.ts)
export type EditOp = 'heal' | 'feed' | 'older' | 'younger' | 'longer' | 'shorter' | 'smite' | 'rename' | 'gift' | 'teach' | 'tax' | 'war' | 'peace' | 'ally' | 'unally' | 'rebel' | 'givetrait' | 'taketrait' | 'geneup' | 'genedown' | 'setweapon' | 'setmetal' | 'gearreset';

// resource: paints a resource (see R in constants.ts: rock, iron, copper, gold or gems) on the land, or clears whatever lies there when res is 0
// map: raise or lower the ground one step (sea, shore, meadow, hills, mountain), smooth out odd patches, or stamp an island into the sea
export type Brush =
  | { kind: 'terrain'; terrain: number }
  | { kind: 'tree' }
  | { kind: 'resource'; res: number }
  | { kind: 'map'; op: 'raise' | 'lower' | 'smooth' | 'island' }
  | { kind: 'spawn'; unit: number }
  | { kind: 'erase' }
  | { kind: 'wreck' }
  | { kind: 'magnet'; phase: 'grab' | 'move' | 'drop' }
  | { kind: 'weather'; what: 'rain' | 'snow' | 'heat' | 'clear' }
  | { kind: 'disaster'; what: 'lightning' | 'fire' | 'extinguish' | 'meteor' | 'quake' };

// inspect: unit, when given, asks for that very creature (so a window can refresh itself after an edit without landing on someone else); -2 asks for the building on that tile
// warop: from the Wars page, end the war between kingdoms a and b ('peace'), or stop the plot between them ('stopplot')
export type ToWorker =
  | { type: 'init'; seed: number; size: number; style: TerrainStyle; options?: GenOptions }
  | { type: 'load'; data: SaveData }
  | { type: 'speed'; value: number }
  | { type: 'apply'; brush: Brush; x: number; y: number; radius: number }
  | { type: 'inspect'; x: number; y: number; req: number; unit?: number }
  | { type: 'edit'; op: EditOp; unit: number; kingdom: number; name?: string }
  | { type: 'warop'; op: 'peace' | 'stopplot'; a: number; b: number }
  | { type: 'laws'; laws: Partial<Laws> }
  | { type: 'save'; slot: string };

// patches: six numbers per changed tile: its number, ground, resource, building, building variant and owner.
// The road of the tile travels in the bits of the variant above the lowest eight (variant + 256 * road), which a byte array drops by itself, so code that does not know about roads still reads the variant right.
// clouds: six numbers per cloud: x, y, radius (tiles), thickness (0 to 1), an id and the kind (0 rain, 1 snow, 2 heat wave)
// fires: an x and a y tile per burning tile; bolts: x, y (tiles) and age (ticks) per lightning bolt
// effects: six numbers per meteor or earthquake: kind (0 meteor, 1 quake), x, y (tiles), radius (tiles), age and life (ticks)
// fx: five numbers per death, arrow or collapsing building to draw (see shared/fx.ts)
// engines: nine numbers per siege engine (see sim/siege.ts); a frame without it (older code, tests) has none
export type FromWorker =
  | { type: 'ready'; tiles: TileArrays; kmeta: Int8Array; seed: number; style: TerrainStyle }
  | { type: 'frame'; tick: number; year: number; units: UnitFrame; patches: Int32Array; kmeta: Int8Array; clouds: Float32Array; fires: Int32Array; bolts: Float32Array; effects: Float32Array; fx: Float32Array; engines?: Float32Array; events: GameEvent[]; stats: Stats | null }
  | { type: 'inspect'; req: number; info: InspectInfo | null }
  | { type: 'saved'; slot: string; data: SaveData; meta: SaveMeta };
