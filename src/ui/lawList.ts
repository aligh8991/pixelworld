import type { Laws } from '../shared/protocol';

// the world laws, with the words the player sees, and how the player's choices are remembered in this browser
export const LAW_LIST: { key: keyof Laws; label: string; hint: string }[] = [
  { key: 'fire', label: 'Fire spreads', hint: 'When off, nothing catches fire and burning stops.' },
  { key: 'weather', label: 'Weather changes the land', hint: 'When off, rain, snow and heat do not change the ground, the trees or the farms.' },
  { key: 'harm', label: 'Disasters hurt people', hint: 'When off, lightning, fire, meteors and earthquakes leave people and animals unharmed.' },
  { key: 'rulers', label: 'Rulers and taxes matter', hint: 'When off, a ruler\'s trait and the tax level change nothing, and kingdoms play as they did before rulers existed.' },
  { key: 'politics', label: 'Diplomacy and rebellions', hint: 'When off, kingdoms do not form alliances, nurse rivalries or rebel on their own. Your war, peace, alliance and rebellion buttons still work.' },
  { key: 'culture', label: 'Faith, culture and knowledge', hint: 'When off, a kingdom\'s culture gives no bonus, faith does not change how kingdoms feel about each other, and kingdoms gather no knowledge. Names, clans, families and faiths still show.' },
];
export const LAW_KEYS: (keyof Laws)[] = ['fire', 'weather', 'harm', 'rulers', 'politics', 'culture'];
export const LAWS_KEY = 'pixelworld.laws';

export function loadLaws(): Laws {
  const laws: Laws = { fire: true, weather: true, harm: true, rulers: true, politics: true, culture: true };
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
