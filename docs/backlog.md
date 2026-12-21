# Backlog

Everything that was asked for and is not finished yet, in the order it is planned. Move an item to Done (with the commit) when it passes the four checks (`npm run typecheck`, `npm test`, `npm run build`, `npx knip@5`) and, for anything on the screen, has been seen on the phone.

## 1. Finish the list

1. **Villages with no rock nearby mine iron instead of stone** (bug). In `tryAssign` in `src/sim/units.ts`, the stone job looks for rock within 24 tiles and, if there is none, digs iron within 24 tiles and counts it as iron, so the village keeps sending workers for stone and never gets any. Planned fix: look wider for rock before giving up, dig iron only now and then (as the ores are), and when nothing is reachable set `noStoneUntil` so the workers do other jobs. Needs a test with a village on a map that has no rock.
2. **Trait effects that are not wired yet:** mood, rule and diplomacy, aura and luck (the catalog is in `src/shared/traits.ts`, the modifiers in `src/sim/traits.ts`).
3. **God powers for traits and equipment:** give or take a trait, set a gene level, and hand out gear, from the Powers tab of the creature window.
4. **Family mechanics:** what the families (`culture.ts`) do beyond remembering parents: marriage, inheritance of land and name, and clans.
5. **Audio:** the Sound setting exists and does nothing yet.
6. **Icons that looked weakest:** the snail, the flower and the genes (`traitIcons.ts`, `interfaceIcons.ts`), redrawn on the 16 by 16 grid and judged in the gallery on the phone.
7. **Things seen only in code, to be tried on the phone:** the Rebel button of a village, the kingdom powers and diplomacy with no creature, and whether popularity and loyalty run from 0 to 100 as the bars assume.
8. **A button on the ruler card that opens the ruler's full creature window.** Today you jump to the ruler and tap the map.
9. **A lockfile** (`package-lock.json`), so installs are the same on every machine.

## 2. Then: polish the mechanics

To be listed after the first part is done, from what the play shows. Candidates: balance of food, stone and wood; how fast kingdoms grow and fall; how wars end; how rulers are chosen; how the villages rebel; what the player can read about why something happened.

## 3. Then: extra features

To be listed with the maintainer. Candidates: sound and music, more races and animals, more disasters, a history of each kingdom, screenshots of the map.

## Done

- The interface art: palette, fonts, 16 by 16 icons, panel kit, motion, gallery (see `docs/art-bible.md`).
- The kingdom, village and building windows, the ruler card and the powers and diplomacy buttons.
- Every window on the palette, with a test (`tests/uicolors.test.ts`).
