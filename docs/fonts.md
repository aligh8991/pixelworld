# Fonts of the interface

The interface uses two pixel fonts, both under the SIL Open Font License 1.1 (free to use and to bundle in a game, not to be sold on their own):

- Pixelify Sans (body text, names, numbers, titles). Regular and bold.
- Silkscreen (tiny labels and the numbers on the bars). Regular and bold.

They come from the npm packages `@fontsource/pixelify-sans` and `@fontsource/silkscreen`, and only their Latin files are used (`latin-400.css` and `latin-700.css`).
The build copies the font files into the game, so nothing is loaded from the net. The license text of each font is inside its package folder in node_modules (the file LICENSE).

## Sizes

The sharpness lab (open the game address with `#sharp`) shows both fonts at sizes counted in screen pixels. On the target phone (Poco X6 Pro) every size looked sharp, and 44 screen pixels looked the sharpest for both fonts.
The true pixel grid of the two fonts is not known for sure (sources give 8 or 12 for Silkscreen and 11 or 16 for Pixelify Sans), so the sizes are chosen as whole multiples of 11 screen pixels, with 44 as the body size, as a precaution.

`src/ui/type.ts` turns a wanted CSS size into the nearest such size for the phone it runs on (`snapFont`), and gives the windows four steps as CSS variables:
`--fs-s` (labels, bar numbers, about 12 CSS pixels), `--fs-m` (text, about 16, which is 44 screen pixels on the target phone), `--fs-l` (titles, about 20) and `--fs-xl` (about 24), plus `--font-body` and `--font-label`.
On a phone with a ratio of 2.75 they are exactly 12, 16, 20 and 24 CSS pixels. On a screen with a ratio of 1 the two small steps both come out at 11 pixels.

The windows and the creature bar use them now. The top bar, the dock, the toasts, the menus and the start screens still use Courier New and move over one by one.
If Pixelify Sans looks soft somewhere in the game, the fallback is m5x7 (public domain), which stays crisp only at 16, 32 and 48 pixels.
