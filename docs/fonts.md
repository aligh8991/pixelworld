# Fonts of the interface

The interface uses two pixel fonts, both under the SIL Open Font License 1.1 (free to use and to bundle in a game, not to be sold on their own):

- Pixelify Sans (body text, names, numbers, titles). Regular and bold.
- Silkscreen (tiny labels and the numbers on the bars). Regular and bold.

They come from the npm packages `@fontsource/pixelify-sans` and `@fontsource/silkscreen`, and only their Latin files are used (`latin-400.css` and `latin-700.css`).
The build copies the font files into the game, so nothing is loaded from the net. The license text of each font is inside its package folder in node_modules (the file LICENSE).

## Sizes

A pixel font is crisp only when each design pixel covers a whole number of screen pixels. On the target phone (Poco X6 Pro) both fonts were sharp at 44 screen pixels and blurred at 28 to 40 and 48 to 64 (found with the sharpness lab, open the game address with `#sharp`).
That fits a grid of 11 design pixels per em, so the sharp sizes are 22, 33, 44, 55 and 66 screen pixels.

`src/ui/type.ts` turns a wanted CSS size into the nearest such size for the phone it runs on (`snapFont`), and gives the windows four steps as CSS variables:
`--fs-s` (labels, bar numbers, about 12 CSS pixels), `--fs-m` (text, about 16), `--fs-l` (titles, about 20) and `--fs-xl` (about 24), plus `--font-body` and `--font-label`.
On a phone with a ratio of 2.75 they are exactly 12, 16, 20 and 24 CSS pixels. On a screen with a ratio of 1 the two small steps both come out at 11 pixels.

The windows and the creature bar use them now. The top bar, the dock, the toasts, the menus and the start screens still use Courier New and move over one by one.
If Pixelify Sans looks soft somewhere, the fallback is m5x7 (public domain), which stays crisp only at 16, 32 and 48 pixels.
