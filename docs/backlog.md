# Backlog

Everything that was asked for and is not finished yet, in the order it is planned. Move an item to Done (with the commit) when it passes the four checks (`npm run typecheck`, `npm test`, `npm run build`, `npx knip@5`) and, for anything on the screen, has been seen on the phone.

## 1. Finish the list

1. **Stone for villages with no rock nearby.** First step done (the stone job looks 48 tiles for rock before it digs iron). Decided: a village with no rock at all does both: it buys stone at the market more readily (with gold and gems), and it plans a quarry earlier. Needs a test with a village on rock-free land.
2. **Small gaps in the traits:** a wanderer cannot yet leave the village for good; Blessed and Cursed do nothing in fire and lightning; the pious temple bonus counts in a village's popularity but not in the mood word of one person.
3. **(Done: see below.)**
4. **Things seen only in code, to be tried on the phone:** the Rebel button of a village, the kingdom powers and diplomacy with no creature, whether popularity and loyalty run from 0 to 100 as the bars assume, the Add grid of traits in the Traits and genes tab, the weapon and metal buttons in the Powers tab, and the sound settings (the three volume sliders and the playlist: whether the songs change at dusk, in a war and in the rain, and whether the crossfades sound natural).
5. **A button on the ruler card that opens the ruler's full creature window.** Today you jump to the ruler and tap the map.
6. **A lockfile** (`package-lock.json`), so installs are the same on every machine. The Make lockfile workflow (`.github/workflows/lockfile.yml`) makes it when it is started by hand; delete the workflow after it has run.
7. **Family, next steps:** inheritance of the name and the land, and the lines of a couple's children in the window (marriage itself is done).
8. **The War button in the kingdom tab does not work** (found on the phone). To be found and fixed.
9. **A diagnostics pass over the buttons:** a way to check that every button of every window does what its label says (a test that taps each one, or a debug screen that lists them), so a dead button like the one in item 8 is found by a check, not by chance.

## 2. Then: polish the mechanics

To be listed after the first part is done, from what the play shows. Candidates: balance of food, stone and wood; how fast kingdoms grow and fall; how wars end; how rulers are chosen; how the villages rebel; what the player can read about why something happened.

## 3. Then: extra features

To be listed with the maintainer. Candidates: more races and animals, more disasters, a history of each kingdom, screenshots of the map.

## Done

- The interface art: palette, fonts, 16 by 16 icons (the snail, the flower and the eight gene icons redrawn), panel kit, motion, gallery (see `docs/art-bible.md`).
- The kingdom, village and building windows, the ruler card and the powers and diplomacy buttons.
- Every window on the palette, with a test (`tests/uicolors.test.ts`).
- Trait effects: happiness, aura, rule, diplomacy and luck (`tests/traiteffects.test.ts`); behavior traits (brave, cowardly, wanderer, content, ambitious, loyal, pious) and Blessed and Cursed in meteors and quakes (`tests/behavior.test.ts`).
- God powers over traits and genes (`tests/godtraits.test.ts`) and over equipment: weapon and metal, kept per person and saved (`tests/loadout.test.ts`).
- Marriage: couples between grown-ups who are not close kin (cousins may marry), children born to the couple, widows may remarry, saved with the families, and the happiness of traits counts in the mood (`tests/marriage.test.ts`).
- Audio: sound effects for fights, buildings, crowns, meteors, quakes, thunder and the news of the realms; wind, rain, birds and crickets, with the wind and rain noise 35% quieter after the test on the phone; effects, music and volume in the settings (`tests/audio.test.ts`).
- Music: five songs written as notes, played by sampled instruments and mastered (`docs/music.md`, `tools/songs`), a playlist that picks the song by day, night, rain and war with crossfades (`src/audio/songs.ts`, `tests/songs.test.ts`), and separate master, music and effects volume sliders.
