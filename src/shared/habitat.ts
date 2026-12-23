import { T, KIND, isWildland } from './constants';
import { domainOf, DOMAIN } from './creatures';

// Where each animal lives: the ground it is placed on when a world is made. Sheep, wolves and bears live on any open or wooded land;
// the deer in the meadows and the woods, the boar in the woods, jungles and marshes and on the savanna, the horse on the grass and the savanna,
// the fish in the sea (shallow and deep), the bird on land and the shores.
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
HABITATS[KIND.FISH] = within(T.DEEP, T.OCEAN);
HABITATS[KIND.BIRD] = (t: number): boolean => isWildland(t) || t === T.SAND || t === T.SWAMP;

// whether an animal of this kind lives on this kind of ground
export function livesOn(kind: number, ground: number): boolean {
  const h = HABITATS[kind];
  return h ? h(ground) : false;
}

// Whether a creature of this kind can be on this kind of ground at all (a building on it is another matter, see animalWalkable in sim/animals.ts):
// on land, anywhere but the water, the lava and the mountains; in the water, only on the sea; in the air, anywhere.
export function enters(kind: number, ground: number): boolean {
  const d = domainOf(kind);
  if (d === DOMAIN.AIR) return true;
  if (d === DOMAIN.WATER) return ground <= T.OCEAN;
  return ground > T.OCEAN && ground !== T.LAVA && ground !== T.MOUNTAIN;
}
