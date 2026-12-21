# Music

Five pieces, composed, arranged, mixed and mastered in code (numpy, scipy, numba; no samples). The game plays the OGG files in `public/music/`.

- `tools/pieces.py` has the tunes, the chords and the arrangement of each piece.
- `tools/make_music.py` has the instruments (guitar, strings, horns, choir, bells, drums), the mix and the mastering. (It still holds an older set of pieces; they are not used.)

| Piece | For | Mode and meter | Loudness |
|---|---|---|---|
| `lantern_road` | day, peace | D Dorian, 6/8 | -16 LUFS |
| `harvest_fair` | day, lively | G Mixolydian, fast 6/8 (a dance) | -16 LUFS |
| `moonlit_cloister` | night | E Phrygian, slow 3/4 (a chant) | -18.5 LUFS |
| `iron_banners` | war | D Phrygian, heavy 6/8 (a march) | -14.5 LUFS |
| `hearth_and_rain` | rain | F Lydian, 3/4 | -17 LUFS |

Peaks stay under -1 dBFS. Each piece loops without a seam (the reverb tail is laid over the start).

## Rules for the tunes

- Each tune is a short motif repeated, varied and sent up and down the chord, in phrases of 4 + 4 bars that answer each other.
- The arrangement is open: one player carries the tune, a second at most answers it, and some bars are left to the drone.
- Every melody note is checked against the mode when the script runs, so a wrong note stops the build.

## What was taken from Skyrim (Jeremy Soule)

- String themes, horn calls, an ecclesiastical choir, and long drones with the bass and the tune moving apart.
- Rhythmic string ostinatos, and washes of static harmony.
- Minor with the sixth and seventh left natural (Aeolian, Dorian); taiko, low strings and a men's choir for power.

## What was taken from Stronghold (Robert Euvino)

- Simple folk harmony: no sevenths or ninths, open triads and fifths.
- Medieval instruments, even where not historically exact, and one palette for many moods: suspense, serenity, triumph, happiness, chaos.

## Medieval modes and rhythms

- A mode has a final (where it ends) and a tenor (the reciting tone); the drone sits on the final and its fifth.
- Chant moves by step. Phrygian ends on the semitone above the final falling to it (F-E, Eb-D). Lydian has a raised fourth.
- Dances: the saltarello is quick and triple, with a leap; a hemiola (two against three) keeps it moving.

## How the files are made

- `python tools/pieces.py [folder]` writes `.wav` and `.ogg` for each piece (needs numpy, scipy, numba and ffmpeg).
- The **Make music** workflow (`.github/workflows/make-music.yml`) runs by itself when `tools/pieces.py` or `tools/make_music.py` is pushed, and by hand from the Actions tab. It commits the OGG files to `public/music/` and starts the site deploy. The deploy itself only serves the committed files.
- Tuning the sound: the levels of each instrument are the numbers in `DRY`, `SEND` (make_music.py) and each piece's `bus` and `pad_gain`; the loudness of each piece is its `lufs`; the layers of each section are the arguments of `S(...)`.
