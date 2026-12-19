# Pixelworld art bible (interface)

One page of rules. Every icon, panel and screen follows it. When a rule is in the way, change the rule here first, then the art.
The look is the wood frame and parchment page, in the spirit of WorldBox but with its own drawing. Nothing is copied from it.

## 1. The five rules

1. One palette (section 2). A color that is not in it is not used.
2. One outline: the ink color, 1 pixel, on every icon and every portrait. Panels use it as the outer line.
3. One light: from the top left. Highlights sit top and left, shade sits bottom and right. This holds for icons, buttons, bars and slots.
4. One grid: icons are 16 by 16 pixels, the layout runs on 8 CSS pixels, and everything is drawn at whole multiples (no 1.5x, no blur).
5. One depth system: a bevel (light top-left edge, dark bottom-right edge). No rounded corners, no blurred shadows, no gradients except the portrait ground.

## 2. Palette (28 colors)

Each family is a ramp of dark, mid and light. Use the mid for fills, the light for the highlight and the dark for shade.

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

The tab colors already in the game stay as they are. They are treated as extra accents and are mapped to the nearest family when an icon is redrawn.

### Contrast (measured)

- Ink on parchment light: 13.2 to 1. Ink on parchment mid: 11.1 to 1.
- Wood-extra numbers on parchment light: 8.2 to 1.
- Gold title on wood extra: 7.0 to 1. White on wood dark: 14.6 to 1.
- Dark green on parchment: 6.5 to 1. Dark red on parchment: 8.3 to 1.
- White on the mid green is only 4.2 to 1 and on the mid orange 2.8 to 1, so text on a colored fill always gets a 1-pixel ink outline. Text without a fill behind it never goes below 4.5 to 1.

## 3. Icons

- Size: 16 by 16 pixels, drawn centered with a margin of 1 pixel. Shown at 2x (32 px) in tiles and at 1x-2x only in whole steps.
- Outline: 1 pixel in ink around the whole silhouette. Inside lines are a darker tone of the fill, not ink.
- Shading: three tones per material (dark, mid, light). Highlight at the top left, shade at the bottom right. At most 6 colors in one icon besides the outline.
- Silhouette first: an icon has to be told from the others by its outline alone, in black on white. One main shape, no tiny parts.
- Meaning by color family (section 2), so an icon can be tinted by the game (for a kingdom color) only in one marked area, the banner or the cloth.
- Tone rim for traits: good green, bad red, neutral stone; the rim is part of the tile, not of the icon.
- Test every icon on the parchment mid and on the wood dark, at 1x and 2x, before it is accepted.
- Portraits and map units follow the same outline and light, but keep their own 18 by 20 grid.

## 4. Type

- Body, names and numbers: Pixelify Sans (OFL), regular and bold. Tiny labels in capitals (HP, AGE): Silkscreen (OFL). Both are bundled with the game, never loaded from the net, and their license files are kept in the repository.
- Sizes: 14, 16 and 20 CSS pixels for text, 24 for window titles. Nothing in between. Fall back to m5x7 (public domain) only if the gallery shows Pixelify Sans soft on the target phone.
- No smoothing, no letter-spacing tricks. Line height 1.3 for paragraphs.
- Text on the map (labels, bubbles) has a 1-pixel ink outline.

## 5. Panels and controls

- Window: 4-pixel ink line, 4-pixel wood frame with bevel, parchment page. One offset shadow (4 px down, no blur) under the whole window and nothing else.
- Title bar: 48 px tall, wood mid, gold title. Tabs: 48 px, wood light, the selected one is parchment with a gold top edge.
- Button: 48 px tall at least, wood with a bevel, 2 px dip when pressed. Danger buttons are red, nothing else is.
- Slot (icon over a number): 64 px tall, parchment with a sunken bevel (shade top-left, light bottom-right).
- Bar: 24 px tall, sunken, a fill in one family, a 1-pixel highlight along the top of the fill, a text over it with an ink outline. Fills: health green, hunger orange then red, mood green, orange, red.
- Touch targets are 48 px at least, with 8 px between them.
- Spacing scale: 4, 8, 16, 24. Nothing else.
- Panels are drawn as one shared kit (the 9-slice idea: decorated corners, plain even centers), so every window, bar and toast is the same material.

## 6. Motion

- All UI motion is stepped (CSS steps), never smooth: pressed button 2 px down, a window opens in 3 steps over about 120 ms, a number that changes flashes gold for 300 ms, a bar slides to its new value in 4 steps.
- Nothing moves for more than 200 ms except the label tip.
- A setting turns the motion off.

## 7. How the art is made and checked

- Icons and panels are drawn in code from pixel maps, as now, so they stay small and need no image files.
- A developer-only gallery screen shows every icon and component at 1x and 2x on parchment and on wood. An icon or control is accepted only after it has been seen there, on the target phone.
- A change to this page comes before a change to the art.

## 8. Order of work

1. This page, approved.
2. Fonts bundled, gallery screen.
3. Creature set redrawn (traits, genes, stats, bars).
4. Shared panel kit.
5. All other icons.
6. Motion.
