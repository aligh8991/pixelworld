// The traits and the genes of people. This file is only data, so the simulation and the screen can both read it.
// Nothing here is used by the fighting, the work or the births yet: see sim/traits.ts for what a person has and what it adds up to.

// The numbers a trait or a gene can change. The first nine are percentages (a trait of +25 makes the number a quarter higher); the last three are points.
export type StatKey = 'damage' | 'speed' | 'health' | 'lifespan' | 'fertility' | 'work' | 'learn' | 'rule' | 'diplomacy' | 'happy' | 'aura' | 'luck';

export const PERCENT_STATS: StatKey[] = ['damage', 'speed', 'health', 'lifespan', 'fertility', 'work', 'learn', 'rule', 'diplomacy'];
export const POINT_STATS: StatKey[] = ['happy', 'aura', 'luck'];

// the lowest and the highest a stat can come to however many traits and genes a person has: a multiplier for the percentages, points for the others
export const STAT_LIMITS: Record<StatKey, number[]> = {
  damage: [0.5, 2.5],
  speed: [0.6, 1.6],
  health: [0.5, 2.5],
  lifespan: [0.6, 1.6],
  fertility: [0.1, 3],
  work: [0.5, 2],
  learn: [0.5, 2.5],
  rule: [0.5, 2],
  diplomacy: [0.5, 2],
  happy: [-30, 30],
  aura: [-10, 10],
  luck: [-10, 10],
};

export type TraitGroup = 'body' | 'mind' | 'spirit';

export const TRAIT = {
  STRONG: 0,
  WEAK: 1,
  FAST: 2,
  SLOW: 3,
  TOUGH: 4,
  FRAGILE: 5,
  LONG_LIVED: 6,
  SHORT_LIVED: 7,
  FERTILE: 8,
  INFERTILE: 9,
  WISE: 10,
  DULL: 11,
  CLEVER: 12,
  AMBITIOUS: 13,
  CONTENT: 14,
  KIND: 15,
  CRUEL: 16,
  BRAVE: 17,
  COWARDLY: 18,
  INDUSTRIOUS: 19,
  LAZY: 20,
  CHARISMATIC: 21,
  HOTHEADED: 22,
  LOYAL: 23,
  PIOUS: 24,
  LUCKY: 25,
  UNLUCKY: 26,
  BLESSED: 27,
  CURSED: 28,
  WANDERER: 29,
} as const;

export const TRAIT_COUNT = 30;

// A person's traits are one bit each in a number, and this bit marks someone whose traits and genes were rolled from the world and not inherited (the people a god places, and people from an old save).
export const TRAIT_FOUNDER_FLAG = 1 << 30;

export interface TraitDef {
  id: number;
  name: string;
  group: TraitGroup;
  // the trait that cannot be held together with this one, or -1
  opposite: number;
  // 1 for a good trait, -1 for a bad one, 0 for one that is neither
  tone: number;
  effects: Partial<Record<StatKey, number>>;
  text: string;
}

function def(id: number, name: string, group: TraitGroup, opposite: number, tone: number, effects: Partial<Record<StatKey, number>>, text: string): TraitDef {
  return { id, name, group, opposite, tone, effects, text };
}

export const TRAITS: TraitDef[] = [
  def(TRAIT.STRONG, 'Strong', 'body', TRAIT.WEAK, 1, { damage: 25, work: 10 }, 'Hits harder and works wood and stone faster.'),
  def(TRAIT.WEAK, 'Weak', 'body', TRAIT.STRONG, -1, { damage: -25, work: -10 }, 'Hits softer and works wood and stone more slowly.'),
  def(TRAIT.FAST, 'Fast', 'body', TRAIT.SLOW, 1, { speed: 25 }, 'Walks faster.'),
  def(TRAIT.SLOW, 'Slow', 'body', TRAIT.FAST, -1, { speed: -25 }, 'Walks more slowly.'),
  def(TRAIT.TOUGH, 'Tough', 'body', TRAIT.FRAGILE, 1, { health: 30 }, 'Takes more to bring down.'),
  def(TRAIT.FRAGILE, 'Fragile', 'body', TRAIT.TOUGH, -1, { health: -30 }, 'Is brought down more easily.'),
  def(TRAIT.LONG_LIVED, 'Long-lived', 'body', TRAIT.SHORT_LIVED, 1, { lifespan: 25 }, 'Lives a quarter longer.'),
  def(TRAIT.SHORT_LIVED, 'Short-lived', 'body', TRAIT.LONG_LIVED, -1, { lifespan: -25 }, 'Lives a quarter less.'),
  def(TRAIT.FERTILE, 'Fertile', 'body', TRAIT.INFERTILE, 1, { fertility: 50 }, 'More likely to have children.'),
  def(TRAIT.INFERTILE, 'Infertile', 'body', TRAIT.FERTILE, -1, { fertility: -75 }, 'Much less likely to have children.'),
  def(TRAIT.WISE, 'Wise', 'mind', TRAIT.DULL, 1, { rule: 20, learn: 25 }, 'Rules better and learns faster.'),
  def(TRAIT.DULL, 'Dull', 'mind', TRAIT.WISE, -1, { rule: -20, learn: -25 }, 'Rules worse and learns more slowly.'),
  def(TRAIT.CLEVER, 'Clever', 'mind', -1, 1, { work: 15 }, 'Works and builds faster.'),
  def(TRAIT.AMBITIOUS, 'Ambitious', 'mind', TRAIT.CONTENT, 0, {}, 'Seeks the crown and dreams of founding a village.'),
  def(TRAIT.CONTENT, 'Content', 'mind', TRAIT.AMBITIOUS, 0, { happy: 3 }, 'Stays put and is happier at home.'),
  def(TRAIT.KIND, 'Kind', 'mind', TRAIT.CRUEL, 1, { aura: 5 }, 'Makes the people nearby happier.'),
  def(TRAIT.CRUEL, 'Cruel', 'mind', TRAIT.KIND, -1, { aura: -5 }, 'Makes the people nearby unhappier.'),
  def(TRAIT.BRAVE, 'Brave', 'mind', TRAIT.COWARDLY, 1, { damage: 10 }, 'Fights harder and flees less.'),
  def(TRAIT.COWARDLY, 'Cowardly', 'mind', TRAIT.BRAVE, -1, { damage: -10 }, 'Fights less hard and flees more.'),
  def(TRAIT.INDUSTRIOUS, 'Industrious', 'mind', TRAIT.LAZY, 1, { work: 20 }, 'Works faster.'),
  def(TRAIT.LAZY, 'Lazy', 'mind', TRAIT.INDUSTRIOUS, -1, { work: -20 }, 'Works more slowly.'),
  def(TRAIT.CHARISMATIC, 'Charismatic', 'mind', -1, 1, { diplomacy: 15 }, 'Makes friends and allies more easily.'),
  def(TRAIT.HOTHEADED, 'Hotheaded', 'mind', -1, -1, { diplomacy: -15 }, 'Picks fights and makes war more likely.'),
  def(TRAIT.LOYAL, 'Loyal', 'mind', -1, 1, {}, 'Stays loyal to the ruler, and does not plot.'),
  def(TRAIT.PIOUS, 'Pious', 'spirit', -1, 1, { happy: 2 }, 'Has strong faith and is happier near holy places.'),
  def(TRAIT.LUCKY, 'Lucky', 'spirit', TRAIT.UNLUCKY, 1, { luck: 5 }, 'Good things happen to them now and then.'),
  def(TRAIT.UNLUCKY, 'Unlucky', 'spirit', TRAIT.LUCKY, -1, { luck: -5 }, 'Bad things happen to them now and then.'),
  def(TRAIT.BLESSED, 'Blessed', 'spirit', TRAIT.CURSED, 1, { happy: 10 }, 'Is happier, and disasters hurt less.'),
  def(TRAIT.CURSED, 'Cursed', 'spirit', TRAIT.BLESSED, -1, { happy: -10 }, 'Is unhappier, and disasters hurt more.'),
  def(TRAIT.WANDERER, 'Wanderer', 'spirit', -1, 0, {}, 'Roams far, may leave the village, and makes a good settler.'),
];

// ---- genes ----
// A person has a level from 0 to 3 of each gene, two bits each in one number. A child gets each gene from one parent or the other.

export const GENE = {
  HEALTH: 0,
  LIFESPAN: 1,
  SPEED: 2,
  DAMAGE: 3,
  FERTILITY: 4,
  INTELLIGENCE: 5,
  MUTAGENIC: 6,
  HARMFUL: 7,
} as const;

export const GENE_COUNT = 8;
export const GENE_MAX_LEVEL = 3;

export interface GeneDef {
  id: number;
  name: string;
  // the stat the gene adds to (the number in steps at the level the person has), or null for the two genes that work in other ways
  stat: StatKey | null;
  // for the six stat genes: what the gene adds at level 0, 1, 2 and 3. Mutagenic: the chance of a gene changing at a birth, in percentage points. Harmful: how much it dulls every other gene, in percent.
  steps: number[];
  text: string;
}

export const GENES: GeneDef[] = [
  { id: GENE.HEALTH, name: 'Health', stat: 'health', steps: [0, 10, 25, 50], text: 'More health.' },
  { id: GENE.LIFESPAN, name: 'Lifespan', stat: 'lifespan', steps: [0, 10, 20, 35], text: 'A longer life.' },
  { id: GENE.SPEED, name: 'Speed', stat: 'speed', steps: [0, 5, 10, 20], text: 'Faster on foot.' },
  { id: GENE.DAMAGE, name: 'Damage', stat: 'damage', steps: [0, 10, 20, 40], text: 'Hits harder.' },
  { id: GENE.FERTILITY, name: 'Fertility', stat: 'fertility', steps: [0, 15, 30, 60], text: 'More children.' },
  { id: GENE.INTELLIGENCE, name: 'Intelligence', stat: 'learn', steps: [0, 10, 20, 40], text: 'Learns faster.' },
  { id: GENE.MUTAGENIC, name: 'Mutagenic', stat: null, steps: [0, 5, 10, 20], text: 'Genes change more often at a birth.' },
  { id: GENE.HARMFUL, name: 'Harmful', stat: null, steps: [0, 10, 20, 30], text: 'Dulls every other gene.' },
];
