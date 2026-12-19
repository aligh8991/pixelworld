# The simulation (`src/sim`)

The game world is simulated in a web worker (`worker.ts`). The screen sends it messages (brushes, edits, laws, save, inspect) and it sends back frames. This page says what each file is for and in what order a tick runs.

## Time

- A tick is 100 ms of game time at normal speed. Ten ticks are one second, and a game year is 12 seconds (120 ticks).
- Things that need not run every tick run once a second (`tick % 10 === 0`) or less often.
- The world has its own random numbers (`rng.ts`). Anything that must be the same every time (names, traits, the lie of the land for roads) is worked out from a hash of the world seed instead, so it never touches them.

## Order of a tick (`step.ts`)

1. `updateDuties`: rulers and mayors go about their duties before anybody decides what to do (`duties.ts`).
2. Every unit is updated: people (`updateUnit`, `units.ts`) and boats (`updateBoat`, `ports.ts`).
3. People on a road go a little further (`roadwalk.ts`); armour gives back part of the damage of this tick (`armour.ts`); the magnet tool and the siege engines move.
4. Once a second, in this order: villages (`updateKingdoms`, `kingdom.ts`), ports, families (`updateCulture`), rulers and mayors (`updateRulers`), the economy (`updateIndustry`), war, politics, and expansion (`updateExpansion`: link roads every second, daughter villages and loyalty every ten seconds).
5. Every two seconds new villages are founded from groups of people who have none (`foundingScan`).
6. Weather, disasters, fire, and the slow growth of trees and cooling of lava.
7. `updateDuties` again, for whoever was named ruler or mayor in this very tick.

## Files

### The world

- `world.ts`: the types (`World`, and `Kingdom`, also called `Village`: one village), creating a world, events, and the grid of units.
- `worldgen.ts`, `noise.ts`, `names.ts`, `rng.ts`: making the land, the names of villages, and random numbers.
- `serialize.ts`, `extras.ts`: saving and loading (`extras.ts` holds what is kept outside the world: rulers, mayors, rebellions, families, and so on).
- `laws.ts`: the switches the player sets (rulers, politics, culture, and so on).
- `worker.ts`: the worker. It receives messages, runs ticks, and builds the frames sent to the screen.
- `step.ts`: the tick loop. `brush.ts`: what the player's tools do. `inspect.ts`: the text of the inspect window, the stats and the kingdom list (`step.ts` passes these on, so other files can import them from there).

### People

- `units.ts`: people and animals: spawning, jobs (wood, stone, farm, build, wander), walking, fighting, dying.
- `pathfind.ts`: finding a way over the ground.
- `duties.ts`: rulers and mayors walk their land and never work, serve or leave as settlers.
- `culture.ts`: names, traits, families (who was born to whom), clans, faiths, moods.
- `ruler.ts`: the ruler of every kingdom and the mayor of every village. `succession.ts`: who inherits the crown (own children, then the nearest kin, then the oldest grown-up).
- `gear.ts`, `arms.ts`, `armour.ts`: what soldiers carry and wear, and what it does in a fight.
- `portrait.ts`, `unitView.ts`: the lines and numbers shown for a person.

### Villages and kingdoms

- `kingdom.ts`: ONE village: founding it, houses, fields, the work scores of its people, births, the economy once a second. `kingdoms.ts`: a KINGDOM as a whole: which villages belong together, and the capital.
- `castle.ts`: the walls (shape, gates, stages), where houses and fields may stand, and the plan items that builders work through.
- `layout.ts`: the lattice of lots and alleys, the avenues and streets, and the four arms of the avenues (`armToward`).
- `roads.ts`: laying the streets of a village. `linkroads.ts`: the winding road from a daughter village to its parent, from gate to gate. `roadwalk.ts`: walking faster on a road.
- `expand.ts`: daughter villages (where the settlers go, the village limit) and loyalty (a village that is unhappy breaks away).
- `rebuild.ts`: what happens to a building that is knocked down.
- `kingdomView.ts`: the facts about each kingdom that the Kingdoms page shows.

### Economy

- `economy.ts`, `bonus.ts`, `industry.ts`, `knowledge.ts`, `trade.ts`, `court.ts`: popularity, bonuses, the economy and its buildings, knowledge, trade, and taxes under a ruler.
- `ports.ts`: docks, harbors and boats.

### War and diplomacy

- `war.ts`: wars, soldiers, armies and generals. `siege.ts`: siege engines. `warView.ts`: the wars and plots shown on the Wars page.
- `relations.ts`: opinions and alliances. `politics.ts`: how kingdoms judge each other, ally, go to war and rebel.
- Villages of one kingdom are never allies or enemies of each other: they are one kingdom (`sameKingdom` in `kingdoms.ts`), and `politics.ts` skips them.

### Nature and tools

- `weather.ts`, `fire.ts`, `disaster.ts`, `magnet.ts`, `edit.ts`, `fx.ts`: weather, fires and lightning, disasters, the magnet tool, the edits the player makes from the screen, and the effects that are drawn.

## Tests

- Tests are in `tests/`, one file for each part (`heir.test.ts` for the crown, `linkroads.test.ts` for the roads between villages, and so on). Shared starting worlds are in `tests/helpers.ts`.
- Some tests simulate a village for many minutes of game time and are slow; the whole set takes a few minutes.
- Before a change is done: `npm run typecheck`, `npm test`, `npm run build` and `npx knip@5`.
