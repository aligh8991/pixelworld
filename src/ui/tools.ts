import { T, R, KIND_NAMES, TERRAIN_NAMES } from '../shared/constants';
import type { Brush } from '../shared/protocol';
import { terrainIcon, treeIcon, unitIcon, smiteIcon, wreckIcon, handIcon } from './icons';
import { rainIcon, snowIcon, heatIcon, clearSkyIcon, lightningIcon, fireIcon, putOutIcon, meteorIcon, quakeIcon } from './weatherIcons';
import { magnetIcon, editIcon, lawsIcon, boulderIcon, clearResourceIcon, raiseIcon, smoothIcon, islandIcon } from './influenceIcons';

// The tools of the dock: the tabs, the tools in each tab and the brush sizes.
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
  terrain.push({ id: 'm-raise', label: 'Raise', icon: raiseIcon(true), brush: { kind: 'map', op: 'raise' } });
  terrain.push({ id: 'm-lower', label: 'Lower', icon: raiseIcon(false), brush: { kind: 'map', op: 'lower' } });
  terrain.push({ id: 'm-smooth', label: 'Smooth', icon: smoothIcon(), brush: { kind: 'map', op: 'smooth' } });
  terrain.push({ id: 'm-island', label: 'Island', icon: islandIcon(), brush: { kind: 'map', op: 'island' } });
  // ores and stone are painted on the land like trees; the last tool clears whatever lies on the ground
  terrain.push({ id: 'r-rock', label: 'Stone', icon: boulderIcon('#8f8c9a', '#b4b1c0', '#615e6e'), brush: { kind: 'resource', res: R.ROCK } });
  terrain.push({ id: 'r-iron', label: 'Iron ore', icon: boulderIcon('#7a8aa8', '#aab8d0', '#4a5878'), brush: { kind: 'resource', res: R.IRON } });
  terrain.push({ id: 'r-copper', label: 'Copper ore', icon: boulderIcon('#d98a4a', '#f2b478', '#9a5a2a'), brush: { kind: 'resource', res: R.COPPER } });
  terrain.push({ id: 'r-gold', label: 'Gold ore', icon: boulderIcon('#ffd23a', '#fff4a8', '#c4901a'), brush: { kind: 'resource', res: R.GOLD } });
  terrain.push({ id: 'r-gems', label: 'Gems', icon: boulderIcon('#46d2ff', '#c9f4ff', '#1f8fc0'), brush: { kind: 'resource', res: R.GEMS } });
  terrain.push({ id: 'r-clear', label: 'Clear ground', icon: clearResourceIcon(), brush: { kind: 'resource', res: R.NONE } });
  const life: Tool[] = [0, 1, 2, 3, 4, 5, 6].map((k) => ({ id: 'k' + k, label: KIND_NAMES[k], icon: unitIcon(k), brush: { kind: 'spawn', unit: k } as Brush }));
  life.push({ id: 'erase', label: 'Smite', icon: smiteIcon(), brush: { kind: 'erase' } });
  life.push({ id: 'wreck', label: 'Wreck', icon: wreckIcon(), brush: { kind: 'wreck' } });
  const weather: Tool[] = [
    { id: 'rain', label: 'Rain', icon: rainIcon(), brush: { kind: 'weather', what: 'rain' } },
    { id: 'snow', label: 'Snow', icon: snowIcon(), brush: { kind: 'weather', what: 'snow' } },
    { id: 'heat', label: 'Heat', icon: heatIcon(), brush: { kind: 'weather', what: 'heat' } },
    { id: 'clear', label: 'Clear sky', icon: clearSkyIcon(), brush: { kind: 'weather', what: 'clear' } },
  ];
  const disasters: Tool[] = [
    { id: 'lightning', label: 'Lightning', icon: lightningIcon(), brush: { kind: 'disaster', what: 'lightning' } },
    { id: 'meteor', label: 'Meteor', icon: meteorIcon(), brush: { kind: 'disaster', what: 'meteor' } },
    { id: 'quake', label: 'Earthquake', icon: quakeIcon(), brush: { kind: 'disaster', what: 'quake' } },
    { id: 'fire', label: 'Fire', icon: fireIcon(), brush: { kind: 'disaster', what: 'fire' } },
    { id: 'putout', label: 'Put out', icon: putOutIcon(), brush: { kind: 'disaster', what: 'extinguish' } },
  ];
  // the Edit tool has no brush: tapping with it opens the inspect window, which has the edit buttons; Laws opens the laws menu
  const influence: Tool[] = [
    { id: 'magnet', label: 'Magnet', icon: magnetIcon(), brush: { kind: 'magnet', phase: 'grab' } },
    { id: 'edit', label: 'Edit', icon: editIcon(), brush: null },
    { id: 'laws', label: 'Laws', icon: lawsIcon(), brush: null },
  ];
  return { god: [{ id: 'inspect', label: 'Inspect', icon: handIcon(), brush: null }], terrain, life, weather, disasters, influence };
}
