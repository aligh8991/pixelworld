# Pixelworld

A pixel-art god sandbox for the phone browser. You spawn people and animals, paint terrain, and watch AI kingdoms found villages, farm, grow and build castles on their own. You never control a kingdom.

This is **Milestone 1**: terrain, units, spawning races, and one or more kingdoms that grow from a village into a walled castle.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173/pixelworld/
npm test           # simulation unit tests (vitest)
npm run typecheck  # optional, full TypeScript check
npm run build      # production build into dist/
```

Node 20 or newer is recommended.

## Deploy to GitHub Pages

1. Push this folder to your repo (the repo name is expected to be `pixelworld`).
2. In the repo go to **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`. `.github/workflows/deploy.yml` runs the tests, builds with the right base path and publishes.

The workflow passes the repo name as `BASE_PATH`, so a different repo name works without edits. For local builds, `BASE_PATH` defaults to `/pixelworld/` (see `vite.config.ts`).

On a phone, open the site and use "Add to Home screen". It is a manifest-only PWA (no service worker, no offline cache, as requested).

## How to play

- **God tab (default):** drag to pan, pinch to zoom, tap anything to inspect it.
- **Terrain tab:** pick a tile type or tree, then drag to paint. One finger paints, two fingers pan and zoom. The S/M/L button changes brush size.
- **Life tab:** pick a race or animal and tap or drag to spawn. Put 3 or more of the same race close together on open land and they found a kingdom. Smite removes life.
- **Top bar:** menu, year, speed (pause, 1x, 2x, 5x, 10x), population.
- **Menu:** kingdom list, history log, save slots, settings. Events also pop up as toasts you can tap to jump to.
- Desktop: mouse wheel zooms, right or middle drag pans.

## What the kingdoms do

- Each kingdom has food, wood and stone and a utility-scored governor that decides what to build next (houses, farms, stockpile) and how many people do each job (build, farm, chop, mine).
- **Stage 1 (palisade):** 6 or more people, a house and 12 wood. The ring follows the terrain: rays are cast from the village center, pulled in where water or mountains are in the way, smoothed, then traced into a closed 4-connected loop with a gate facing open land.
- **Stage 2 (stone keep):** 14 or more people, 3 houses and 15 stone (or being attacked). A 2x2 keep is placed near the center, palisades are upgraded to stone walls and the gate becomes a gatehouse.
- Population grows from births while there is housing, food and popularity.
- Wolves and bears hunt sheep and lone villagers. Sheep and predators breed slowly.
- Races: elves chop 30% more wood and settle near forest, dwarves mine 50% more stone and settle near hills and can cross mountains, orcs are tougher with higher base popularity and bigger houses.

## Project layout

```
src/
  shared/   constants and the worker message protocol
  sim/      pure TypeScript simulation (runs in a Web Worker)
    worldgen, noise, rng, world (state), pathfind (A*), units (AI),
    castle (ring planner), kingdom (founding, governor), economy,
    step (tick, god powers, inspect), serialize, worker
  render/   PixiJS renderer and procedural pixel art
    spriteData (ASCII sprites), sprites (generators), chunkPainter, GameRenderer
  save/     IndexedDB saves and settings
  ui/       React screens: title, new world, game HUD, panels
tests/      vitest tests for worldgen, pathfinding, castle, popularity, kingdoms, saves, combat
public/     manifest and icons
```

How it fits together: the worker runs a fixed 10 Hz tick (up to 10x speed with a time budget per frame) and posts typed-array snapshots of the units plus a patch list of changed tiles. The renderer keeps its own copy of the tile arrays, repaints only dirty 16x16 chunks into canvas textures, and interpolates unit positions between snapshots.

## Art direction

All art is generated in code. Tiles are 12x12 pixels, units about 10x11. Everything has a dark plum outline, the palette is warm and saturated, and the kingdom color appears on roofs, banners, tunics, the territory tint and the border lines. Walls autotile to their neighbors. Close-up, units show small work bubbles (axe, pick, hammer, wheat, bread, swords).

The look is based on the three WorldBox screenshots: top-down view, flat-front buildings, bushy outlined trees, tinted territory borders and thought bubbles. The pixels are original and the palette is different.

## Honest status

The simulation (everything in `src/sim`) was run and tested in Node before packaging: world generation for all three styles, pathfinding, castle rings, founding, growth to about 700 people across 11 kingdoms, predators, and a save and load round trip. The 14 tests in `tests/` pass.

The React, PixiJS and Vite parts (`src/render`, `src/ui`, `src/main.tsx`, the build config) could not be installed or compiled in the environment where this was written, because it had no internet access. They are written against the PixiJS 8 and React 18 APIs but have **never been run**. Expect to fix a few small errors on your first `npm run dev` or `npm run typecheck`. Send me the error text and I will fix it.

Known gaps in Milestone 1: no day/night or seasons, no diplomacy or war, no sound, no roads, only terrain, tree and life tools, and resources are added to the kingdom stock on completion instead of being carried.

## Next milestones

2. Seasons, day/night and fire.
3. Popularity inputs (tax, ration, ale, church), granary and mill chains.
4. Stage 3 castle (towers, moat, inner walls).
5. Diplomacy, troops, war and sieges.
6. Weather and disaster powers, then influence powers.
7. Sound, roads, polish.
