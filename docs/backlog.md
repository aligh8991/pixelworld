# Backlog

Everything that was asked for and is not finished yet, in the order it is planned. Move an item to Done (with the commit) when it passes the four checks (`npm run typecheck`, `npm test`, `npm run build`, `npx knip@5`) and, for anything on the screen, has been seen on the phone.

## 1. Finish the list

The first list is finished (see Done). One thing is waiting: the check of the brushes (`tests/brushes.test.ts`, item 9) was added after the last green deploy, so it has not been seen to pass yet.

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
- Audio: sound effects for fights, buildings, crowns, meteors, quakes, thunder and the news of the realms; wind, rain, birds and crickets, with the wind and rain noise at 0.65 of its old level after the test on the phone (`51ea189`); effects, music and volume in the settings (`tests/audio.test.ts`).
- Music: five songs written as notes, played by sampled instruments and mastered (`docs/music.md`, `tools/songs`), a playlist that picks the song by day, night, rain and war with crossfades (`src/audio/songs.ts`, `tests/songs.test.ts`), and separate master, music and effects volume sliders.
- Stone for villages with no rock nearby: a village with fewer than 6 rock, hill or mountain tiles within 24 tiles opens its market earlier (30 people, 0.5 stone a second), sells gold and gems down to 1, and stops searching for a quarry; other villages plan a quarry at 14 people and 2 houses when stone is under 12 (`aef4396`, `5beb309`, `tests/rockpoor.test.ts` in `e0b1191`).
- The small gaps in the traits: Blessed and Cursed in fire and lightning, the pious bonus in a person's mood, and wanderers who leave their kingdom for good (`a18d2c0`, `4c7f575`, `bcbe368`, `cabd100`, `c49f7b2`, `tests/traitgaps.test.ts` in `9268581`). A wanderer who leaves only roams near the village; it does not leave the map.
- Things tried on the phone: the Rebel button, the kingdom powers and diplomacy, the popularity and loyalty bars, the Add grid of traits, the weapon and metal buttons, and the sound settings. All worked.
- The button on the ruler card that opens the ruler's full creature window (`98e058c`, `a8966b4`, `efb132f`, `tests/rulercard.test.ts` in `b30cfde`).
- A lockfile (`package-lock.json`), made by the Make lockfile workflow, which was deleted after it ran (`51ea189`).
- Family: the children of a person are listed in the window of a parent, and a wife takes the clan of her husband at marriage (`dfd91e3`, `d00843a`, `tests/family.test.ts` in `622aed9`). There is no land owned by a person, so there is none to inherit.
- The War button of the kingdom tab: it chose a village of the same kingdom as its enemy; it now skips them (`fa12b79`, `tests/playerwar.test.ts` in `0d1afa2`).
- A diagnostics pass over the buttons: every order of the windows has a check that it changes something (`tests/buttons.test.ts`, `0aaa6f3`), and so has every tool of the dock (`tests/brushes.test.ts`, `849749b`). Both fail when a new order or tool is added without a check.
