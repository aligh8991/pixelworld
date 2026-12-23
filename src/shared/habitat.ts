import { T, KIND, isWildland } from './constants';

// Where each animal lives: the ground it is placed on when a world is made. Sheep, wolves and bears live on any open or wooded land;
// the deer in the meadows and the woods, the boar in the woods, jungles and marshes and on the savanna, the horse on the grass and the savanna.
type Habitat = (t: number) => boolean;

function within(...ground: number[]): Habitat {
  return (t: number): boolean => ground.indexOf(t) >= 0;
}

const HABITATS: Habitat[] = [];
HABITATS[KIND.SHEEP] = isWildland;
HABITATS[KIND.WOLF] = isWildland;
HABITATS[KIND.BEAR] = isWildland;
HABITATS[KIND.DEER] = within(T.GRASS, T.FOREST, T.AUTUMN, T.TAIGA);
HABITATS[KIND.BOAR] = within(T.FOREST, T.JUNGLE, T.SWAMP, T.AUTUMN, T.SAVANNA);
HABITATS[KIND.HORSE] = within(T.GRASS, T.SAVANNA);

// whether an animal of this kind lives on this kind of ground
export function livesOn(kind: number, ground: number): boolean {
  const h = HABITATS[kind];
  return h ? h(ground) : false;
}
