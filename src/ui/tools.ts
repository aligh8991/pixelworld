import { T, R, KIND_NAMES, TERRAIN_NAMES } from '../shared/constants';
import { spawnableKinds } from '../shared/creatures';
import type { Brush } from '../shared/protocol';
import { terrainIcon, treeIcon, unitIcon } from './icons';
import { artUrl } from './artUrl';

// The tools of the dock: the tabs, the tools in each tab and the brush sizes.
// The terrain swatches, the tree and the creatures are the art of the map (see icons.ts); every other tool has an icon of the icon set (toolIcons.ts and the others), turned into a picture by artUrl.ts.
export interface Tool {
  id: string;
  label: string;
  icon: string;
  brush: Brush | null;
}

export type Cat = 'god' | 'terrain' | 'life' | 'weather' | 'disasters' | 'influence';

export const CATS: Cat[] = ['god', 'terrain', 'life', 'weather', 'disasters', 'influence'];
export const CAT_LABEL: Record<Cat, string> = { god: 'God', terrain: 'Terrain', life: 'Life', weather: 'Weather', disasters: 'Disasters', influence: 'Influence' };

export const BRUSH_SIZES = [1, 2, 4];
export const BRUSH_DOT = [8, 16, 28];
export const BRUSH_NAME = ['Small', 'Medium', 'Large'];

export function buildTools(): Record<Cat, Tool[]> {
  const terrain: Tool[] = [T.DEEP, T.OCEAN, T.SAND, T.GRASS, T.FOREST, T.HILLS, T.MOUNTAIN, T.SNOW, T.SWAMP, T.LAVA, T.DESERT, T.SAVANNA, T.JUNGLE, T.TAIGA, T.TUNDRA, T.AUTUMN].map((t) => ({
    id: 't' + t,
    label: TERRAIN_NAMES[t],
    icon: terrainIcon(t),
    brush: { kind: 'terrain', terrain: t } as Brush,
  }));
  terrain.push({ id: 'tree', label: 'Tree', icon: treeIcon(), brush: { kind: 'tree' } });
  // the map tools: raise or lower the ground a step, smooth out odd patches, stamp an island into the sea
  terrain.push({ id: 'm-raise', label: 'Raise', icon: artUrl('tool_raise'), brush: { kind: 'map', op: 'raise' } });
  terrain.push({ id: 'm-lower', label: 'Lower', icon: artUrl('tool_lower'), brush: { kind: 'map', op: 'lower' } });
  terrain.push({ id: 'm-smooth', label: 'Smooth', icon: artUrl('tool_smooth'), brush: { kind: 'map', op: 'smooth' } });
  terrain.push({ id: 'm-island', label: 'Island', icon: artUrl('tool_island'), brush: { kind: 'map', op: 'island' } });
  // ores and stone are painted on the land like trees; the last tool clears whatever lies on the ground
  terrain.push({ id: 'r-rock', label: 'Stone', icon: artUrl('tool_ore', '#8f8c9a'), brush: { kind: 'resource', res: R.ROCK } });
  terrain.push({ id: 'r-iron', label: 'Iron ore', icon: artUrl('tool_ore', '#7a8aa8'), brush: { kind: 'resource', res: R.IRON } });
  terrain.push({ id: 'r-copper', label: 'Copper ore', icon: artUrl('tool_ore', '#d98a4a'), brush: { kind: 'resource', res: R.COPPER } });
  terrain.push({ id: 'r-gold', label: 'Gold ore', icon: artUrl('tool_ore', '#ffd23a'), brush: { kind: 'resource', res: R.GOLD } });
  terrain.push({ id: 'r-gems', label: 'Gems', icon: artUrl('tool_ore', '#46d2ff'), brush: { kind: 'resource', res: R.GEMS } });
  terrain.push({ id: 'r-clear', label: 'Clear ground', icon: artUrl('tool_clearres'), brush: { kind: 'resource', res: R.NONE } });
  // one tool for every person and every animal in the table of creatures (see spawnableKinds in creatures.ts)
  const life: Tool[] = spawnableKinds().map((k) => ({ id: 'k' + k, label: KIND_NAMES[k], icon: unitIcon(k), brush: { kind: 'spawn', unit: k } as Brush }));
  life.push({ id: 'erase', label: 'Smite', icon: artUrl('skull'), brush: { kind: 'erase' } });
  life.push({ id: 'wreck', label: 'Wreck', icon: artUrl('tool_wreck'), brush: { kind: 'wreck' } });
  const weather: Tool[] = [
    { id: 'rain', label: 'Rain', icon: artUrl('tool_rain'), brush: { kind: 'weather', what: 'rain' } },
    { id: 'snow', label: 'Snow', icon: artUrl('tool_snow'), brush: { kind: 'weather', what: 'snow' } },
    { id: 'heat', label: 'Heat', icon: artUrl('tool_heat'), brush: { kind: 'weather', what: 'heat' } },
    { id: 'clear', label: 'Clear sky', icon: artUrl('tool_clear'), brush: { kind: 'weather', what: 'clear' } },
  ];
  const disasters: Tool[] = [
    { id: 'lightning', label: 'Lightning', icon: artUrl('tool_lightning'), brush: { kind: 'disaster', what: 'lightning' } },
    { id: 'meteor', label: 'Meteor', icon: artUrl('tool_meteor'), brush: { kind: 'disaster', what: 'meteor' } },
    { id: 'quake', label: 'Earthquake', icon: artUrl('tool_quake'), brush: { kind: 'disaster', what: 'quake' } },
    { id: 'fire', label: 'Fire', icon: artUrl('tool_fire'), brush: { kind: 'disaster', what: 'fire' } },
    { id: 'putout', label: 'Put out', icon: artUrl('tool_putout'), brush: { kind: 'disaster', what: 'extinguish' } },
  ];
  // the Edit tool has no brush: tapping with it opens the inspect window, which has the edit buttons; Laws opens the laws menu
  const influence: Tool[] = [
    { id: 'magnet', label: 'Magnet', icon: artUrl('tool_magnet'), brush: { kind: 'magnet', phase: 'grab' } },
    { id: 'edit', label: 'Edit', icon: artUrl('pencil'), brush: null },
    { id: 'laws', label: 'Laws', icon: artUrl('scales'), brush: null },
  ];
  return { god: [{ id: 'inspect', label: 'Inspect', icon: artUrl('tool_hand'), brush: null }], terrain, life, weather, disasters, influence };
}
