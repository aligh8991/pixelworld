# Backlog

Everything that was asked for and is not finished yet, in the order it is planned. Move an item to Done (with the commit) when it passes the four checks (`npm run typecheck`, `npm test`, `npm run build`, `npx knip@5`) and, for anything on the screen, has been seen on the phone.

## 1. Finish the list

1. **Stone for villages with no rock nearby.** First step done (the stone job looks 48 tiles for rock before it digs iron). Still open: what a village with no rock at all should do for stone (buy it at the market with gold and gems more readily, or plan a quarry earlier), once the symptom is known. Needs a test with a village on rock-free land.
2. **Small gaps in the traits:** a wanderer cannot yet leave the village for good; Blessed and Cursed do nothing in fire and lightning; the pious temple bonus counts in a village's popularity but not in the mood word of one person.
3. **Audio, to be heard on the phone:** the first version is in (see Done). To check by ear: whether the sounds are too loud or too quiet against each other, whether the music is wanted, and whether anything crackles on a weak phone. The knobs are in `src/audio/synth.ts` (the sounds), `src/audio/plan.ts` (what is heard, how far, and how often) and `src/audio/sound.ts` (levels).
4. **Things seen only in code, to be tried on the phone:** the Rebel button of a village, the kingdom powers and diplomacy with no creature, whether popularity and loyalty run from 0 to 100 as the bars assume, the Add grid of traits in the Traits and genes tab, the weapon and metal buttons in the Powers tab, and the sound settings.
5. **A button on the ruler card that opens the ruler's full creature window.** Today you jump to the ruler and tap the map.
6. **A lockfile** (`package-lock.json`), so installs are the same on every machine.
7. **Family, next steps:** inheritance of the name and the land, and the lines of a couple's children in the window (marriage itself is done).

## 2. Then: polish the mechanics

To be listed after the first part is done, from what the play shows. Candidates: balance of food, stone and wood; how fast kingdoms grow and fall; how wars end; how rulers are chosen; how the villages rebel; what the player can read about why something happened.

## 3. Then: extra features

To be listed with the maintainer. Candidates: more races and animals, more disasters, a history of each kingdom, screenshots of the map, sound files recorded by hand in place of the made ones.

## Done

- The interface art: palette, fonts, 16 by 16 icons (the snail, the flower and the eight gene icons redrawn), panel kit, motion, gallery (see `docs/art-bible.md`).
- The kingdom, village and building windows, the ruler card and the powers and diplomacy buttons.
- Every window on the palette, with a test (`tests/uicolors.test.ts`).
- Trait effects: happiness, aura, rule, diplomacy and luck (`tests/traiteffects.test.ts`); behavior traits (brave, cowardly, wanderer, content, ambitious, loyal, pious) and Blessed and Cursed in meteors and quakes (`tests/behavior.test.ts`).
- God powers over traits and genes (`tests/godtraits.test.ts`) and over equipment: weapon and metal, kept per person and saved (`tests/loadout.test.ts`).
- Marriage: couples between grown-ups who are not close kin (cousins may marry), children born to the couple, widows may remarry, saved with the families, and the happiness of traits counts in the mood (`tests/marriage.test.ts`).
- Audio: sound effects for fights, buildings, crowns, meteors, quakes, thunder and the news of the realms; wind, rain, birds and crickets; a calm, a night and a war tune; effects, music and volume in the settings. All of it is made in the browser, so there are no sound files (`tests/audio.test.ts`).
