import type { Rng } from './rng';

const PARTS = [
  [['Al', 'Bren', 'Cor', 'Dun', 'Eld', 'Fal', 'Gar', 'Hal', 'Mar', 'Wes'], ['ford', 'mere', 'ton', 'hold', 'wick', 'dale']],
  [['Ael', 'Syl', 'Lor', 'Ith', 'Cal', 'Fae'], ['indor', 'thas', 'wen', 'riel', 'anor', 'ilen']],
  [['Gro', 'Kra', 'Uzg', 'Mog', 'Zug', 'Thra'], ['nash', 'gul', 'dush', 'tok', 'bar', 'mok']],
  [['Dur', 'Kaz', 'Bar', 'Thor', 'Gim', 'Bor'], ['in', 'gar', 'dum', 'bek', 'heim', 'rok']],
];

export function kingdomName(race: number, rng: Rng): string {
  const p = PARTS[race];
  return rng.pick(p[0]) + rng.pick(p[1]);
}
