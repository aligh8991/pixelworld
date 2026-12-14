// Building registry. Ids 1-8 already exist in the simulation (shared/constants B).
// Ids 9 and up are new building types that the renderer can already draw;
// the simulation starts placing them in a later milestone.
export const BX = {
  WINDMILL: 9,
  GRANARY: 10,
  SAWMILL: 11,
  MINE: 12,
  QUARRY: 13,
  WELL: 14,
  MARKET: 15,
  BREWERY: 16,
  SMITHY: 17,
  TEMPLE: 18,
  TAVERN: 19,
  BARRACKS: 20,
  WATCHTOWER: 21,
  ARCHERTOWER: 22,
  FISHDOCK: 23,
  HARBOR: 24,
};

export const BUILDING_KEYS = ['', 'townhall', 'house', 'farm', 'palisade', 'wall', 'gate', 'keep', 'stockpile', 'windmill', 'granary', 'sawmill', 'mine', 'quarry', 'well', 'market', 'brewery', 'smithy', 'temple', 'tavern', 'barracks', 'watchtower', 'archertower', 'fishdock', 'harbor'];

export const BUILDING_LABELS = ['', 'Town hall', 'House', 'Farm', 'Palisade', 'Stone wall', 'Gate', 'Keep', 'Stockpile', 'Windmill', 'Granary', 'Sawmill', 'Mine', 'Quarry', 'Well', 'Market', 'Brewery', 'Smithy', 'Temple', 'Tavern', 'Barracks', 'Watch tower', 'Archer tower', 'Fishing dock', 'Harbor'];

export const HOUSE_TIER_NAMES = ['Tent', 'Hut', 'House', 'Stone house', 'Manor'];

export function isKitBuilding(id: number): boolean {
  return id >= 9 && id < BUILDING_KEYS.length;
}
