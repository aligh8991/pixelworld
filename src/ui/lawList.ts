import type { Laws } from '../shared/protocol';

// the world laws, with the words the player sees, and how the player's choices are remembered in this browser
// group is the section of the laws screen the law stands in (see LAW_GROUPS), as in the laws list of WorldBox: the natural laws, then life, then the kingdoms, then war
export const LAW_GROUPS: string[] = ['Nature', 'Life', 'Kingdoms', 'War'];

export const LAW_LIST: { key: keyof Laws; label: string; hint: string; group: string }[] = [
  { key: 'fire', group: 'Nature', label: 'Fire spreads', hint: 'When off, nothing catches fire and burning stops.' },
  { key: 'weather', group: 'Nature', label: 'Weather changes the land', hint: 'When off, rain, snow and heat do not change the ground, the trees or the farms.' },
  { key: 'harm', group: 'Nature', label: 'Disasters hurt people', hint: 'When off, lightning, fire, meteors and earthquakes leave people and animals unharmed.' },
  { key: 'disasters', group: 'Nature', label: 'Random disasters', hint: 'When on, now and then a meteor falls, the ground splits or a fire breaks out somewhere on the land by itself, about once in five minutes. Off until you switch it on.' },
  { key: 'aging', group: 'Life', label: 'People grow old', hint: 'When off, grown people and animals stop aging and nobody dies of old age. Children still grow up.' },
  { key: 'births', group: 'Life', label: 'Children are born', hint: 'When off, no child is born, and a woman who is with child is not.' },
  { key: 'hunger', group: 'Life', label: 'Hunger and starvation', hint: 'When off, nobody is hungry any more, so nobody starves.' },
  { key: 'routines', group: 'Life', label: 'Daily routines', hint: 'When off, villagers only work and wander. When on, a villager out for a stroll may go home to rest (it heals a little), drink and talk at the tavern or pray at the temple.' },
  { key: 'hunting', group: 'Life', label: 'Hunting', hint: 'When on, villagers out for a stroll hunt the sheep of nearby herds, far more when the village is short of food. A kill brings 8 food. A herd of fewer than four is left alone.' },
  { key: 'fishing', group: 'Life', label: 'Fishing', hint: 'When on, villagers out for a stroll fish from a shore near the village, far more when the village is short of food. A catch brings 4 food, and three casts in four make one. A village with no shore has no fishers.' },
  { key: 'crafting', group: 'Life', label: 'Smithing and crafting', hint: 'When on, a villager out for a stroll may work at the smithy and forge an iron or copper kit for a soldier who has none of his own. It costs one ore (the village keeps three back) and stays with the soldier for life.' },
  { key: 'rulers', group: 'Kingdoms', label: 'Rulers and taxes matter', hint: 'When off, a ruler\'s trait and the tax level change nothing, and kingdoms play as they did before rulers existed.' },
  { key: 'culture', group: 'Kingdoms', label: 'Faith, culture and knowledge', hint: 'When off, a kingdom\'s culture gives no bonus, faith does not change how kingdoms feel about each other, and kingdoms gather no knowledge. Names, clans, families and faiths still show.' },
  { key: 'expansion', group: 'Kingdoms', label: 'Villages found new villages', hint: 'When off, villages send out no settlers, so every kingdom stays as many villages as it has.' },
  { key: 'breakaway', group: 'Kingdoms', label: 'Unhappy villages break away', hint: 'When off, a village stays with its kingdom however unhappy it is.' },
  { key: 'wanderers', group: 'Kingdoms', label: 'Wanderers leave home', hint: 'When off, restless people stay in their village instead of leaving it for good.' },
  { key: 'politics', group: 'War', label: 'Diplomacy and rebellions', hint: 'When off, kingdoms do not form alliances, nurse rivalries or rebel on their own. Your war, peace, alliance and rebellion buttons still work.' },
  { key: 'wars', group: 'War', label: 'Kingdoms start wars', hint: 'When off, kingdoms plot and declare no wars on their own, and plots that are going on stop. Your war button still works.' },
  { key: 'conquest', group: 'War', label: 'Villages can be conquered', hint: 'When off, a siege never takes the village: the siege bar stops just short of full.' },
  { key: 'raids', group: 'War', label: 'Raiders wreck buildings', hint: 'When off, soldiers in enemy land fight but knock nothing down.' },
];
export const LAW_KEYS: (keyof Laws)[] = ['fire', 'weather', 'harm', 'rulers', 'politics', 'culture', 'wars', 'conquest', 'raids', 'expansion', 'breakaway', 'wanderers', 'aging', 'births', 'hunger', 'disasters', 'routines', 'hunting', 'fishing', 'crafting'];
export const LAWS_KEY = 'pixelworld.laws';

export function loadLaws(): Laws {
  const laws: Laws = { fire: true, weather: true, harm: true, rulers: true, politics: true, culture: true, wars: true, conquest: true, raids: true, expansion: true, breakaway: true, wanderers: true, aging: true, births: true, hunger: true, disasters: false, routines: true, hunting: true, fishing: true, crafting: true };
  try {
    const raw = window.localStorage.getItem(LAWS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      for (const k of LAW_KEYS) if (typeof p[k] === 'boolean') laws[k] = p[k];
    }
  } catch (err) {
    // an unreadable choice means the defaults
  }
  return laws;
}

export function saveLaws(laws: Laws): void {
  try {
    window.localStorage.setItem(LAWS_KEY, JSON.stringify(laws));
  } catch (err) {
    // the choice still holds for this game
  }
}
