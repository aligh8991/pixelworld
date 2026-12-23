# Feature phase: the agreed plan

Goal: match WorldBox as closely as is useful, and keep what is our own (kingdoms, rulers and dynasties, knowledge, personal gear, daily life). Art is drawn in code in the current pixel style. Old saves do not need to load: everything unusable is removed to keep the code clean. The unit cap stays at 2048. No new races, no monsters but the dragon (the rest are for later), no bombs, no sleeping, no map overlays beyond the three there are.

## Build order

1. Clean break and foundation: remove legacy and save-migration code; a creature registry (category, stats, diet, habitat, movement domain, behaviour, sprite recipe) with new ids; a pose that travels from the simulation to the renderer; movement domains (land, water, air, both); larger sprite sizes.
2. The dock, as WorldBox's: Main, Unit (when a creature is selected), World shaping, Kingdoms, Creatures, Nature and disasters, Destruction, Other.
3. Animals and ecology: the WorldBox animals plus deer, boar, horse, fish, birds and the unicorn; habitats by biome; diets, predation, herds; livestock near villages that feeds them.
4. Animations: swim, drown, wade, run, flee, proper sail; daily-life poses (idle, eat, drink, talk, pray, rest, fish, hunt, forge, build, harvest, carry); all combat poses; burning, frozen, stunned; birth, marriage, crowning; animal poses (graze, charge, flee, attack, swim, fly, die; no howl); surf and swash, splashes, ripples, dust, wakes (no footprints).
5. The dragon: flying, large sprite, fire.
6. The navy: warships that need a discovery, carry soldiers as well, two cannons, limited ammo refilled at the harbour from iron, prefer ships then soldiers then buildings and civilians last; they intercept, bombard and blockade; a Naval warfare law; a spawn button.
7. War goals (all), conquered rulers, kingdom powers (spite, friendship, inspiration, whisper of war, discord, unity); naval goals are both their own and part of the land war.
8. The library building, discovery gating of iron and copper, new gear art.
9. The remaining powers: bless and curse (timed boosts or penalties, and a trait given or taken), pour water (a drag brush like the rain power of WorldBox), force, flick, dispel, powerup; then a performance pass.

Every step has its own law switches and tests.
