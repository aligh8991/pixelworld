# Music

Five pieces, composed, arranged, mixed and mastered in code (numpy, scipy, numba; no samples). The game plays the OGG files in `public/music/`.

- `tools/pieces.py` has the songs: the tune, the chord of every bar and the arrangement of each section.
- `tools/make_music.py` has the studio: the instruments, the voice leading, the placement, the mix and the mastering.

| Piece | For | Mode and meter | Loudness |
|---|---|---|---|
| `lantern_road` | day, peace | D Dorian, 6/8 | -17 LUFS |
| `harvest_fair` | day, lively | G Mixolydian, 6/8 (a dance) | -16.5 LUFS |
| `moonlit_cloister` | night | E Phrygian, 3/4 (a chant) | -19 LUFS |
| `iron_banners` | war | D Phrygian, 6/8 (a march) | -16 LUFS |
| `hearth_and_rain` | rain | F Lydian, 3/4 | -18 LUFS |

Each song has a verse, a chorus (the hook), a bridge or a lament, and a final chorus. True peak stays under -1 dBTP. Each piece loops without a seam (the reverb tail is laid over the start).

## How the studio works

- **Harmony.** Every bar has a chord. A bass line and three inner voices are found by voice leading: each voice moves as little as it can, notes shared by two chords are held, parallel fifths and octaves are avoided, and the inner voices stay under the tune. The tune is checked against the chords, and every note against the mode.
- **Tuning.** Equal temperament, A = 440 Hz, for the guitar, the bells and the tunes. Held strings and voices lean their thirds and fifths toward just intonation (60 percent). A section has a few cents of spread; a solo has none.
- **Placement.** Each instrument has its own bus with a high-pass and an EQ: violins left, violas and cellos right, the guitar left, the flute right, the solo in front, horns and choir behind. A small room and a hall are sent in different amounts, so near sounds stay dry and far ones sit back. The low end is mono.
- **Master.** A gentle EQ (a cut near 250 and 450 Hz, a lift near 3 kHz and above 6.5 kHz), a slow glue compressor, loudness set per piece, a limiter with a true-peak check, and dither to 16 bits.

## What was taken from Skyrim and Stronghold

- Skyrim (Jeremy Soule): string themes, horn calls, a church choir, long drones, rhythmic ostinatos, static harmony in the bridge, minor modes with the sixth and seventh left natural, taiko and low strings for power.
- Stronghold (Robert Euvino): simple folk harmony, medieval instruments, one palette for many moods.

## How the files are made

- `python tools/pieces.py [folder]` writes `.wav` and `.ogg` for each piece (needs numpy, scipy, numba and ffmpeg).
- The **Make music** workflow (`.github/workflows/make-music.yml`) runs by itself when `tools/pieces.py` or `tools/make_music.py` is pushed, and by hand from the Actions tab. It commits the OGG files to `public/music/` and starts the site deploy.
- Tuning the sound: the level of each instrument group is in `BUS` (make_music.py) and in each piece's `bus`; the loudness of each piece is its `lufs`; the layers of each section are the arguments of `Sec(...)`.
