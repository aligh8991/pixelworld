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

Each family is a ramp of dark, mid and light. Use the mid for fills, the light for the highlight and the dark for shade. The gallery (Colors tab) shows them next to the oak theme the windows use now.

| Family | Dark | Mid | Light | Used for |
| --- | --- | --- | --- | --- |
| Ink (outline, text) | #1f1620 | #2a1d14 | - | outlines, body text |
| Wood | #3a2414 | #7a5434 | #c79a62 | frames, title bars, buttons |
| Wood extra | #5a3a22 | #a07344 | - | numbers on parchment, tab faces |
| Parchment | #a8895a | #e6d3a3 | #f3e6c4 | window body, slots, rows |
| Green (good, life) | #2f5a2a | #4f8a2f | #8cc04a | health, growth, good traits |
| Red (danger) | #7a1f1a | #c2392b | #e8705a | harm, war, bad traits, close |
| Gold (royalty) | #8a5a12 | #d9a62b | #ffd23a | crowns, titles, selected, follow |
| Blue (water, calm) | #1f3f7a | #2f6fc0 | #7ab4f0 | water, men, peace |
| Orange (warning) | #8a4a10 | #c2711c | #f0a040 | hunger, fire, middle moods |
| Purple (mind, magic) | #5a2f7a | #9a5ac8 | - | genes, magic, faith |
| Stone (neutral) | #3a3a44 | #6b6b78 | #a8a8b4 | metal, no-effect, disabled |

Color meaning is fixed: green is good, red is bad, gold is rank, orange is a warning, grey is nothing. Never use red for something good.

The windows take their colors from `src/ui/theme.ts` (the oak theme). It is close to this palette but not the same; the two are brought together when the icons are redrawn.

### Contrast (measured)

- Ink on parchment light: 13.2 to 1. Ink on parchment mid: 11.1 to 1.
- Wood-extra numbers on parchment light: 8.2 to 1.
- Gold title on wood extra: 7.0 to 1. White on wood dark: 14.6 to 1.
- Dark green on parchment: 6.5 to 1. Dark red on parchment: 8.3 to 1.
- White on the mid green is only 4.2 to 1 and on the mid orange 2.8 to 1, so text on a colored fill always gets a 1-pixel ink outline (the numbers on the bars have one all round). Text without a fill behind it never goes below 4.5 to 1.

## 3. Icons

The game has three icon sets, found when the gallery was built (Icons tab):

- The letter set (`pixelIcons.tsx`, with the traits in `traitIcons.ts` and the menu icons in `menuIcons.ts`): drawn from rows of letters, mostly 9 by 9, used in windows, bars and toasts.
- The small pictures drawn in code in `icons.ts` (the top bar, smite, wreck, hand): 12 by 12.
- The pictures of the dock tools (`weatherIcons.ts`, `influenceIcons.ts`, the terrain, tree and creature swatches in `icons.ts`): 16 by 16.

The rules below apply to all three, and the redraw moves the first two onto the 16 by 16 grid.

- Size: 16 by 16 pixels, drawn centered with a margin of 1 pixel. Shown at 2x (32 px) in tiles and at whole steps only.
- Outline: 1 pixel in ink around the whole silhouette. Inside lines are a darker tone of the fill, not ink.
- Shading: three tones per material (dark, mid, light). Highlight at the top left, shade at the bottom right. At most 6 colors in one icon besides the outline.
- Silhouette first: an icon has to be told from the others by its outline alone, in black on white. One main shape, no tiny parts.
- Meaning by color family (section 2), so an icon can be tinted by the game (for a kingdom color) only in one marked area, the banner or the cloth.
- Tone rim for traits: good green, bad red, neutral stone; the rim is part of the tile, not of the icon.
- Test every icon on the parchment and on the wood dark, at 1x and 2x, in the gallery before it is accepted.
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
- Button: 48 px tall at least. Danger buttons are red, nothing else is.
- Slot (icon over a number): 64 px tall.
- Bar: 24 px tall, a sunken track, a fill in one family with a 2-pixel highlight along its top, and the number over it in Silkscreen with a 1-pixel ink outline all round. Fills: health green, hunger orange then red, mood green, orange, red.
- Touch targets are 48 px at least, with 8 px between them.
- Spacing scale: 4, 8, 16, 24. Nothing else.
- One kit for every screen: windows, the creature bar, the top bar, the dock, the menus and the start screens all take their edges from the same three shadows.

## 6. Motion

- All interface motion is stepped (CSS `steps()`), never smooth: a pressed button dips 2 px, a window rises 16 px into place in 3 steps over 0.12 s, a bar slides to its new value in 4 steps over 0.2 s, and a number that is asked to flash (health on the creature bar, the year on the top bar) turns gold or accent for 0.3 s.
- Nothing runs longer than 0.3 s, except the label tip that fades under the top bar.
- The setting Interface motion (Graphics, in the menu and the settings) turns it all off, and so does a phone that asks for reduced motion.
- Motion belongs to the interface only. The map, the weather and the creatures have their own rules.

## 7. How the art is made and checked

- Icons and panels are drawn in code from pixel maps, as now, so they stay small and need no image files.
- The gallery (open the game address with `#gallery`) shows every font, icon, color and control on parchment, oak paper and dark wood, at 1x and 2x, with the real size of each icon and what is wrong with it. An icon or control is accepted only after it has been seen there, on the target phone.
- The sharpness lab (`#sharp`) shows both fonts at every size in screen pixels.
- A change to this page comes before a change to the art.

## 8. Order of work

Done: this page; the fonts bundled and in every window and screen; the gallery and the sharpness lab; the panel kit; the motion.

Next:

1. Redraw the creature set (traits, genes, stats, bars) on the 16 by 16 grid.
2. Redraw the rest of the letter set and the 12 by 12 pictures, then the dock tools, on the same grid.
3. Bring the theme colors of `theme.ts` together with the palette of section 2.
4. The kingdom and building windows in the WorldBox structure.
