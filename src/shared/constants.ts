export const TILE = 16;
export const CHUNK = 16;
export const DT = 0.1;
export const TICK_MS = 100;
export const YEAR_SEC = 12;
export const ADULT_AGE = 5;
export const MAX_UNITS = 2048;

export const MAP_SIZES = { small: 128, medium: 192, large: 256 };
export type MapSizeName = 'small' | 'medium' | 'large';
export type TerrainStyle = 'continents' | 'islands' | 'pangaea';

export const T = { DEEP: 0, OCEAN: 1, SAND: 2, GRASS: 3, FOREST: 4, HILLS: 5, MOUNTAIN: 6, SNOW: 7, SWAMP: 8, LAVA: 9, DESERT: 10, SAVANNA: 11, JUNGLE: 12, TAIGA: 13, TUNDRA: 14, AUTUMN: 15 };
export const TERRAIN_NAMES = ['Deep ocean', 'Ocean', 'Sand', 'Grass', 'Forest', 'Hills', 'Mountain', 'Snow', 'Swamp', 'Lava', 'Desert', 'Savanna', 'Jungle', 'Taiga', 'Tundra', 'Autumn forest'];
// ground that grows thick woods (and where felled trees grow back)
export function isForestLike(t: number): boolean {
  return t === T.FOREST || t === T.JUNGLE || t === T.TAIGA || t === T.AUTUMN;
}
// ground where fields can be planted
export function isFarmable(t: number): boolean {
  return t === T.GRASS || t === T.SAVANNA || t === T.AUTUMN;
}
// open ground where animals graze and roam
export function isWildland(t: number): boolean {
  return t === T.GRASS || t === T.SAVANNA || isForestLike(t);
}
export const R = { NONE: 0, TREE: 1, ROCK: 2, IRON: 3, FERTILE: 4, HOPS: 5, COPPER: 6, GOLD: 7, GEMS: 8 };
export const RES_NAMES = ['', 'Tree', 'Rock', 'Iron ore', 'Fertile land', 'Hops', 'Copper ore', 'Gold ore', 'Gems'];
// the ores a miner can dig besides stone and iron: copper in the hills, gold and gems in the mountains
export const ORES = [R.GOLD, R.GEMS, R.COPPER];
export const B = { NONE: 0, CENTER: 1, HOUSE: 2, FARM: 3, PALISADE: 4, WALL: 5, GATE: 6, KEEP: 7, STOCKPILE: 8, FISHDOCK: 23, HARBOR: 24 };
export const BUILDING_NAMES = ['', 'Village center', 'House', 'Farm', 'Palisade', 'Stone wall', 'Gate', 'Keep', 'Stockpile', 'Windmill', 'Granary', 'Sawmill', 'Mine', 'Quarry', 'Well', 'Market', 'Brewery', 'Smithy', 'Temple', 'Tavern', 'Barracks', 'Watch tower', 'Archer tower', 'Fishing dock', 'Harbor'];
// tiles a person cannot walk through, by building id: houses, walls, shops, towers, docks. Fields (3) and gates (6) are open.
export const SOLID = [0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];

export const ST = { IDLE: 0, WALK: 1, WORK: 2, FLEE: 3, FIGHT: 4 };
export const JOB = { NONE: 0, WOOD: 1, STONE: 2, FARM: 3, BUILD: 4, WANDER: 5 };
export const JOB_NAMES = ['Idle', 'Cutting wood', 'Mining', 'Farming', 'Building', 'Wandering'];
export const BUB = { NONE: 0, HUNGRY: 1, WOOD: 2, STONE: 3, BUILD: 4, FARM: 5, FIGHT: 6 };

export const KIND = { HUMAN: 0, ELF: 1, ORC: 2, DWARF: 3, SHEEP: 4, WOLF: 5, BEAR: 6, FISHBOAT: 7, TRADESHIP: 8, TRANSPORT: 9 };
export const KIND_NAMES = ['Human', 'Elf', 'Orc', 'Dwarf', 'Sheep', 'Wolf', 'Bear', 'Fishing boat', 'Trade ship', 'Transport ship'];
export const KIND_PLURAL = ['Humans', 'Elves', 'Orcs', 'Dwarves', 'Sheep', 'Wolves', 'Bears', 'Fishing boats', 'Trade ships', 'Transport ships'];
export const KIND_SPEED = [1.8, 2.0, 1.9, 1.5, 1.0, 2.6, 1.9, 2.2, 1.9, 1.7];
export const KIND_HP = [30, 28, 45, 36, 14, 28, 70, 40, 60, 80];
export const KIND_DMG = [2.5, 3, 4.5, 3.5, 0, 6, 9, 0, 0, 0];
export const KIND_HUNGER = [1.5, 1.5, 1.2, 1.5, 0, 0.8, 0.5, 0, 0, 0];

export const WOOD_MUL = [1, 1.3, 1, 1];
export const STONE_MUL = [1, 1, 1, 1.5];
export const HOUSE_CAP = [4, 4, 5, 4];
export const POP_BONUS = [0, 0, 10, 0];

export const KINGDOM_COLORS = ['#d9473f', '#3f7fd9', '#e8b832', '#8b5bc4', '#2fb5a3', '#e5832f', '#d96aa8', '#d8d8c4'];

export function isPerson(kind: number): boolean {
  return kind < 4;
}
