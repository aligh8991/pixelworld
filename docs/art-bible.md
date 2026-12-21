# Pixelworld art bible (interface)

One page of rules. Every icon, panel and screen follows it. When a rule is in the way, change the rule here first, then the art.
The look is the wood frame and parchment page, in the spirit of WorldBox but with its own drawing. Nothing is copied from it.

## 1. The five rules

1. One palette (section 2). A color that is not in it is not used.
2. One outline: the ink color, 1 pixel, on every icon and every portrait. Panels use it as the outer line.
3. One light: from the top left. Highlights sit top and left, shade sits bottom and right. This holds for icons, buttons, bars and slots.
4. One grid: icons are 16 by 16 pixels, the layout runs on 8 CSS pixels, and everything is drawn at whole multiples (no 1.5x, no blur).
5. One depth system: a bevel (section 5). No rounded corners, no blurred shadows, no gradients except the portrait ground.

## 2. Palette (28 colors)

Each family is a ramp of dark, mid and light. Use the mid for fills, the light for the highlight and the dark for shade. The gallery (Colors tab) shows them next to the oak theme the windows use.

| Family | Dark | Mid | Light | Used for |
| --- | --- | --- | --- | --- |
| Ink (outline, text) | #1f1620 | #2a1d14 | - | outlines, body text |
| Wood | #3a2414 | #7a5434 | #c79a62 | frames, title bars, buttons |
| Wood extra | #5a3a22 | #a07344 | - | the window frame, numbers on parchment (dark), tab faces (mid) |
| Parchment | #a8895a | #e6d3a3 | #f3e6c4 | window body, slots, rows |
| Green (good, life) | #2f5a2a | #4f8a2f | #8cc04a | health, growth, good traits |
| Red (danger) | #7a1f1a | #c2392b | #e8705a | harm, war, bad traits, close |
| Gold (royalty) | #8a5a12 | #d9a62b | #ffd23a | crowns, titles, selected, follow |
| Blue (water, calm) | #1f3f7a | #2f6fc0 | #7ab4f0 | water, men, peace |
| Orange (warning) | #8a4a10 | #c2711c | #f0a040 | hunger, fire, middle moods |
| Purple (mind, magic) | #5a2f7a | #9a5ac8 | - | genes, magic, faith |
| Stone (neutral) | #3a3a44 | #6b6b78 | #a8a8b4 | metal, no-effect, disabled |

Color meaning is fixed: green is good, red is bad, gold is rank, orange is a warning, grey is nothing. Never use red for something good. The close button and the open tab are red as well, because red is also the color of the accent.

The windows take their colors from `src/ui/theme.ts` (the oak theme), and it uses only colors of this palette: the frame is Wood extra dark, the page is Parchment light with Parchment mid for boxes and Parchment dark for lines, text is Ink, numbers are Wood extra dark, the accent and danger are Red mid, good news is Green mid, and gold and the title are Gold light. `tests/theme.test.ts` keeps it so.

Every window, the menus, the dock, the top bar, the notices and the start screens use only palette colors (and white or black) in their own code too: the bars, the rims of the traits, the portrait ground, the male and female marks. `tests/uicolors.test.ts` keeps it so; it reads the source of the files on its list and fails on a color that is not in the palette, naming the file. A new window goes on that list when it is made. The colors of the kingdoms themselves (the banners and the names) are the game's own. Not on the list: the label tip and the kingdom labels in `Game.tsx` (the tip still has a gold of its own), the gallery and the sharpness lab (developer pages that show colors on purpose), and the icon art (see below).

### Extra families for icons

The icons need colors the palette has none for, so they use a few extra families. They are for drawing things, not for windows: skin, bone, cool grey, bright yellow, lime, leather, pink and a night purple. Each is dark, mid and light like the others, and the gallery (Colors tab) shows them. The genes and a few tools also have an extra tint of their own to tell them apart.

| Family | Dark | Mid | Light |
| --- | --- | --- | --- |
| Skin | #b0764a | #e8b88a | #ffe0c0 |
| Bone | #9a9aa8 | #e8e4d8 | #ffffff |
| Grey | #4a4a58 | #8a8a98 | #c0c0cc |
| Yellow | #b8860b | #ffd23a | #fff4a8 |
| Lime | #3a6a1a | #7ac03a | #c8f080 |
| Leather | #3a2414 | #8a5a30 | #c0884a |
| Pink | #9a2a4a | #e8709a | #ffc0d8 |
| Night | #1f1620 | #3a2a4a | #6a5a8a |

### Contrast (measured)

- Ink on parchment light: 13.2 to 1. Ink on parchment mid: 11.1 to 1. Ink on the parchment dark line color: 5.0 to 1.
- Wood-extra dark numbers on parchment light: 8.2 to 1, and on parchment mid 6.9 to 1. The mid wood extra is only 3.4 to 1 on parchment light, so it is never used for text.
- Gold light title on the wood extra dark frame: 7.0 to 1, and 4.6 to 1 on the lighter wood of the tabs. White on wood dark: 14.6 to 1.
- Dark green on parchment: 6.5 to 1. Dark red on parchment: 8.3 to 1.
- White on the mid red: 5.4 to 1, white on the mid green only 4.2 to 1 and on the mid orange 3.7 to 1, so text on a colored fill always gets a 1-pixel ink outline (the numbers on the bars have one all round). Text without a fill behind it never goes below 4.5 to 1.

## 3. Icons

Every icon of the game is one icon set (`pixelIcons.tsx`), on the 16 by 16 grid, drawn from rows of letters: the creature icons (stats, traits, genes) in `traitIcons.ts`, the dock tool icons in `toolIcons.ts` and all the others in `interfaceIcons.ts`. The dock turns an icon into a picture with `artUrl.ts`. Only the terrain swatches, the tree and the creatures in the dock are the art of the map itself.

- Size: 16 by 16 pixels, drawn centered with a margin of 1 pixel. Shown at whole steps only: each icon pixel is a whole number of screen pixels (counted in the pixels of the phone, not CSS pixels), so no icon is ever blurred or uneven.
- Outline: 1 pixel in ink around the whole silhouette (the letter o). Inside lines are a darker tone of the fill, not ink.
- Shading: three tones per material (dark, mid, light). Highlight at the top left, shade at the bottom right. At most 7 colors in one icon besides the outline.
- Silhouette first: an icon has to be told from the others by its outline alone, in black on white. One main shape, no tiny parts.
- Meaning by color family (section 2). An icon can be tinted by the game only in one marked area, the letter c (the cloth of a banner, the face of a shield, the clothes of a person, the flecks of an ore).
- Tone rim for traits: good green, bad red, neutral stone; the rim is part of the tile, not of the icon.
- Test every icon on the parchment and on the wood dark, at 1x and 2x, in the gallery before it is accepted. `tests/icons16.test.ts` checks the grid, the colors, the outline and that no pixel is loose. Check the direction of every ray, hand and arrow too: a ray that points the wrong way was missed once.
- Portraits and map units follow the same outline and light, but keep their own 18 by 20 grid.

## 4. Type

- Body, names and numbers: Pixelify Sans (OFL), regular and bold. Tiny labels and the numbers on the bars: Silkscreen (OFL). Both are bundled with the game through npm packages, never loaded from the net (`docs/fonts.md`).
- Four steps, as CSS variables from `src/ui/type.ts`: `--fs-s` (labels, bar numbers, hints), `--fs-m` (text), `--fs-l` (titles), `--fs-xl`, and `--fs-logo` for the title screen.
- Sizes are chosen in screen pixels and snapped to whole multiples of 11, then turned into CSS pixels for the phone's pixel ratio. On the target phone (ratio 2.75) the steps are exactly 12, 16, 20 and 24 CSS pixels, and the logo 56. The sharpness lab (`#sharp`) showed every size sharp there and 44 screen pixels sharpest, so 16 CSS pixels is the body size.
- No smoothing, no kerning, no synthesised bold. Line height 1.3 for paragraphs.
- Text on the map (labels, bubbles) has a 1-pixel ink outline, and the kingdom labels use the same font.
- Fall back to m5x7 (public domain) only if Pixelify Sans looks soft somewhere.

## 5. Panels and controls

- Window: 4-pixel dark line, 4-pixel wood frame, parchment page with a light inner edge. One drop shadow (4 px down, no blur) under the whole window and nothing else.
- The bevel is one system, set in `src/ui/theme.ts` as three shadows with no blur: raised (light 2 px on the top and left, dark 2 px on the right and 4 px on the bottom), pressed (the opposite, dark on the top and left) and sunken (dark on the top and left, light on the bottom and right).
- What you can press is raised and dips 2 pixels when pressed, with the pressed edge: title bar, tabs, buttons, menu rows and switches, dock tools, the tiles of traits. The choice that is picked is pressed in.
- What only tells you something is sunken: slots, rows of facts, text boxes, the track of a bar, the portrait, the year plate.
- Title bar: 48 px tall, wood mid, gold title. Tabs: 48 px, wood light, the selected one is parchment with an accent top edge and no bevel.
- Button: 48 px tall at least. Danger buttons are red.
- Slot (icon over a number): 64 px tall.
- Bar: 24 px tall, a sunken track, a fill in one family with a 2-pixel highlight along its top, and the number over it in Silkscreen with a 1-pixel ink outline all round. Fills: health green, hunger orange then red, mood green, orange, red, housing blue, loyalty gold.
- Touch targets are 48 px at least, with 8 px between them.
- Spacing scale: 4, 8, 16, 24. Nothing else.
- One kit for every screen: windows, the creature bar, the top bar, the dock, the menus and the start screens all take their edges from the same three shadows.

### The windows of a kingdom, a village and a building

The kingdom window (`KingdomsWindow.tsx`, opened from the Kingdoms page, with the village window inside it) and the building window (`BuildingWindow.tsx`, opened by tapping a building) are built in the manner of WorldBox from the same parts, so a change to one is a change to the other.

- A header on a sunken plate: a 56-pixel wooden square with the banner of the kingdom in its color (or the icon of the building), the name in the large size, and a line of small text under it.
- Bars under the header for the numbers that have a limit or a mood: villages against the most the kingdom may have, popularity, housing, loyalty. Slots under the bars for the plain numbers.
- Tabs of a kingdom: Realm, Ruler, Stores, Villages, Diplomacy, Powers. Its Diplomacy tab shows the wars and has the buttons War, Peace, Ally, Unally and Rebel. Its Powers tab has Rename, Gift supplies, Teach and Taxes.
- Tabs of a village (opened from the Villages tab of a kingdom): Village, Stores, Diplomacy, Powers. Its Diplomacy tab has one button, Rebel (a capital has none, since it rules the kingdom). Its Powers tab is the same as the kingdom's.
- Tabs of a building: Building, Village, Realm, Ruler. A building only shows information: it has no Diplomacy or Powers tab, because a building has nothing of its own to command. A ship or a building of nobody has the Building tab only.
- The ruler is a card: the portrait in a sunken frame, the name and task, the bars of health, hunger and mood, the numbers, the traits as tiles with a tone rim, and the facts of the realm.
- The buttons of the powers and the diplomacy carry a word beside the icon, since they change a whole realm.

## 6. Motion

- All interface motion is stepped (CSS `steps()`), never smooth: a pressed button dips 2 px, a window rises 16 px into place in 3 steps over 0.12 s, a bar slides to its new value in 4 steps over 0.2 s, and a number that is asked to flash (health on the creature bar, the year on the top bar) turns gold or accent for 0.3 s.
- Nothing runs longer than 0.3 s, except the label tip that fades under the top bar.
- The setting Interface motion (Graphics, in the menu and the settings) turns it all off, and so does a phone that asks for reduced motion.
- Motion belongs to the interface only. The map, the weather and the creatures have their own rules.

## 7. How the art is made and checked

- Icons and panels are drawn in code from pixel maps, so they stay small and need no image files.
- The gallery (open the game address with `#gallery`) shows every font, icon, color and control on parchment, oak paper and dark wood, at 1x and 2x, with what is wrong with each icon, and the dock tool by tool. An icon or control is accepted only after it has been seen there, on the target phone.
- The sharpness lab (`#sharp`) shows both fonts at every size in screen pixels.
- A change to this page comes before a change to the art.

## 8. Order of work

Done: this page; the fonts bundled and in every window and screen; the gallery and the sharpness lab; the panel kit; the motion; every icon on the 16 by 16 grid (creature, interface and dock tools); the oak theme on the palette; the kingdom, village and building windows; every window, menu, the dock, the top bar, the notices and the start screens on the palette, with a test.

Next:

1. Look at the whole interface on the phone, window by window, and note what still feels off (the kingdom, village and building windows have only been seen in code so far).
2. Bring the label tip of `Game.tsx` onto the palette, and add that file to the list of `tests/uicolors.test.ts`.
3. Redraw the icons that looked weakest (the snail, the flower, the genes).
