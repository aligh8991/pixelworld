# Backlog

Everything that was asked for and is not finished yet, in the order it is planned. Move an item to Done (with the commit) when it passes the four checks (`npm run typecheck`, `npm test`, `npm run build`, `npx knip@5`) and, for anything on the screen, has been seen on the phone.

## 1. Finish the list

1. **Stone for villages with no rock nearby.** First step done (the stone job looks 48 tiles for rock before it digs iron). Still open: what a village with no rock at all should do for stone (buy it at the market with gold and gems more readily, or plan a quarry earlier), once the symptom is known. Needs a test with a village on rock-free land.
2. **Trait effects still not wired:** Blessed and Cursed in disasters (needs `disaster.ts`), Pious near holy places, and the behavior traits: Loyal, Ambitious, Wanderer, Brave and Cowardly (who plots, who seeks the crown, who leaves as a settler, who flees).
3. **Audio:** the Sound setting exists and does nothing yet.
4. **Things seen only in code, to be tried on the phone:** the Rebel button of a village, the kingdom powers and diplomacy with no creature, whether popularity and loyalty run from 0 to 100 as the bars assume, the Add grid of traits in the Traits and genes tab, and the weapon and metal buttons in the Powers tab.
5. **A button on the ruler card that opens the ruler's full creature window.** Today you jump to the ruler and tap the map.
6. **A lockfile** (`package-lock.json`), so installs are the same on every machine.
7. **Family, next steps:** inheritance of the name and the land, and the lines of a couple's children in the window (marriage itself is done).

## 2. Then: polish the mechanics

To be listed after the first part is done, from what the play shows. Candidates: balance of food, stone and wood; how fast kingdoms grow and fall; how wars end; how rulers are chosen; how the villages rebel; what the player can read about why something happened.

## 3. Then: extra features

To be listed with the maintainer. Candidates: sound and music, more races and animals, more disasters, a history of each kingdom, screenshots of the map.

## Done

- The interface art: palette, fonts, 16 by 16 icons (the snail, the flower and the eight gene icons redrawn), panel kit, motion, gallery (see `docs/art-bible.md`).
- The kingdom, village and building windows, the ruler card and the powers and diplomacy buttons.
- Every window on the palette, with a test (`tests/uicolors.test.ts`).
- Trait effects: happiness, aura, rule, diplomacy and luck (`tests/traiteffects.test.ts`).
- God powers over traits and genes (`tests/godtraits.test.ts`) and over equipment: weapon and metal, kept per person and saved (`tests/loadout.test.ts`).
- Marriage: couples between grown-ups who are not close kin, children born to the couple, widows may remarry, saved with the families, and the happiness of traits counts in the mood (`tests/marriage.test.ts`).
