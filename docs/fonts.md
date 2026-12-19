# Fonts of the interface

The interface uses two pixel fonts, both under the SIL Open Font License 1.1 (free to use and to bundle in a game, not to be sold on their own):

- Pixelify Sans (body text, names, numbers, titles). Regular and bold.
- Silkscreen (tiny labels in capitals, such as HP or AGE). Regular and bold.

They come from the npm packages `@fontsource/pixelify-sans` and `@fontsource/silkscreen`, and only their Latin files are used (`latin-400.css` and `latin-700.css`).
The build copies the font files into the game, so nothing is loaded from the net. The license text of each font is inside its package folder in node_modules (the file LICENSE).

The fonts are loaded for the whole game, but the interface still uses Courier New until the gallery has been judged on the phone (docs/art-bible.md, section 4).
If Pixelify Sans looks soft on the phone, the fallback is m5x7 (public domain), which stays crisp only at 16, 32 and 48 pixels.
