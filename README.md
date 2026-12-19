# Pixelworld

A pixel-art god sandbox for the phone browser. You spawn people and animals, paint terrain, shape the weather and the laws, and watch AI kingdoms found villages, farm, trade, build castles, plot and go to war on their own. You never control a kingdom, there is no win condition, and a kingdom that dies stays dead.

The game is touch-only and made for a portrait phone. The target is a Xiaomi Poco X6 Pro, with room to spare for weaker mid-range phones.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173/pixelworld/
npm test           # the simulation and interface tests (vitest); some take minutes
npm run typecheck  # the full TypeScript check
npm run build      # production build into dist/
```

Node 20 or newer is recommended. The four checks that every change has to pass are `npm run typecheck`, `npm test`, `npm run build` and the unused-code check (knip, see `knip.json`).

## Deploy to GitHub Pages

1. Push this folder to your repo (the repo name is expected to be `pixelworld`).
2. In the repo go to **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`. `.github/workflows/deploy.yml` installs, type-checks, runs the tests, builds with the right base path and publishes.

The workflow passes the repo name as `BASE_PATH`, so a different repo name works without edits. For local builds, `BASE_PATH` defaults to `/pixelworld/` (see `vite.config.ts`).

On a phone, open the site and use "Add to Home screen". It is a manifest-only PWA (no service worker, no offline cache).

## How to play

- **God tab (default):** drag to pan, pinch to zoom, tap a creature or a building to inspect it.
- **Other tabs:** paint terrain, trees and resources, raise or lower the ground, spawn races and animals, call weather and disasters, and use the magnet to carry creatures. One finger paints, two fingers pan and zoom. A button changes the brush size.
- **A tap on a creature** opens a bar at the bottom of the screen with its portrait, name, what it is doing, health, hunger and mood, and its first traits. **Open** shows the full window (overview, details, traits and genes, powers, kingdom). **Follow** keeps the camera on it. A tap on a building opens its window straight away.
- **Top bar:** menu, year and time of day, speed (pause, 1x, 2x, 5x, 10x), population and realms.
- **Menu:** the kingdoms, the wars and plots, the chronicle, the world laws (fire, weather, harm, rulers, politics, culture), save slots and settings. Events also pop up as toasts you can tap to jump to.
- Desktop: the mouse wheel zooms, right or middle drag pans.

## The people

Every person has a stable number and a name, a family (parents are remembered even after they die), and 30 possible traits and 8 genes that are rolled for the first people and inherited by their children. Traits and genes change how hard a person hits, how fast they walk and work, how long they live and how fertile they are. Animals keep their own traits and have no genes. Rulers and heirs, succession, wars and plots are in `src/sim` (see `docs/sim-overview.md` for a tour).

## Project layout

```
src/
  shared/   constants, the worker message protocol, the trait catalog
  sim/      pure TypeScript simulation (runs in a Web Worker)
  render/   PixiJS renderer and the procedural pixel art of the map
  save/     IndexedDB saves and settings
  ui/       React screens: title, new world, the game, the bar and windows, the gallery
tests/      vitest tests: simulation, art, saves, performance and the interface data
docs/       sim-overview.md (the simulation), art-bible.md (the rules of the interface art), fonts.md
public/     manifest and icons
```

How it fits together: the worker runs a fixed 10 Hz tick (up to 10x speed with a time budget per frame) and posts typed-array snapshots of the units plus a patch list of changed tiles. The renderer keeps its own copy of the tile arrays, repaints only dirty chunks into canvas textures, and interpolates unit positions between snapshots. The interface asks the worker about the creature on the screen twice a second.

## Art

All art is generated in code from small pixel maps, so the game needs no image files. The map follows a warm, saturated, dark-outlined pixel look in the spirit of WorldBox, with original pixels and palette. The interface (wood frames, parchment, 48-pixel touch targets) follows `docs/art-bible.md`: one palette, one outline, light from the top left, a 16 by 16 icon grid, stepped motion. The interface fonts are Pixelify Sans and Silkscreen (see `docs/fonts.md`).

**The gallery** is a developer screen that shows every font, icon, color and control on the game's surfaces, so they can be judged on the phone. It has no button: open the game's address with `#gallery` at the end, for example `http://localhost:5173/pixelworld/#gallery`.

## Status

The interface is being reworked step by step: the creature window and bar are done in a first draft, the fonts are loaded but not used yet, and the icons are being redrawn on the 16 by 16 grid. Open work, including the trait effects that are not wired yet (mood, rule and diplomacy, aura and luck), the god powers for traits and equipment, family mechanics, audio, and a known problem where villages with no rock nearby mine iron instead of stone, is tracked in the conversation with the maintainer and will move into an issue list.
