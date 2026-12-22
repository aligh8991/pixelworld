# Music

Five songs, written as notes, played by real sampled instruments (a General MIDI SoundFont through FluidSynth), then mixed and mastered in code. The game plays the OGG files in `public/music/`; they are already made and committed, so nothing is built when the site is deployed.

| Song | For | Mode, meter, tempo | Length | Loudness |
|---|---|---|---|---|
| `lantern_road` | day, peace | D Dorian, 6/8, dotted quarter 66 | 88 s | -17 LUFS |
| `harvest_fair` | day, lively (the market) | G Mixolydian, 4/4 with a 3+3+2 lilt, 108 | 108 s | -16.5 LUFS |
| `moonlit_cloister` | night | A Dorian, slow 4/4, 72 | 135 s | -18 LUFS |
| `iron_banners` | war | D minor with the flat second, 4/4, 126 | 92 s | -15.5 LUFS |
| `hearth_and_rain` | rain, indoors | G major with a lifted fourth, 6/8, 72 | 101 s | -18 LUFS |

True peak stays under -1 dBTP. Each file loops: the reverb tail is laid over the start.

## How a song is written

A song is a Python file in `tools/songs/`. It is a list of sections; in each section every instrument has a line written as bars, for example `"A4:3 F4:1 G4:1 A4:1"` (pitch and length in eighth notes), with chords as `"A3+D4+F4:6"` and `k49` for a drum. The studio checks that every bar adds up. Every chord is a bass note and a three-note voicing that moves by steps from the bar before.

## How the studio plays and mixes it (`tools/orchestra.py`)

- Each instrument is its own MIDI file (with expression swells on long notes and a little human timing), played by FluidSynth into its own stem. MuseScore General is tried first, then FluidR3_GM; `docs/music_report.txt` says which one was used.
- Mix: every stem is set to a common loudness, then a level by role (tune, counter-line, pad, bass), a seat in the orchestra (violins left, cellos and basses right, horns right, harp left), a high-pass and EQ, and sends to a room and a hall reverb (larger for the instruments further back).
- Master: a gentle EQ, a slow glue compressor, loudness per song, a limiter with a true-peak check, dither to 16 bits.
- `tools/make_music.py` holds the shared effects (reverb, EQ, compressor, limiter, loudness) and the built-in synthesisers the studio falls back to if no SoundFont can play.

## Changing a song later

1. Edit the file in `tools/songs/` (the notes, the `vel` of a line for its loudness, the `lufs` of the song).
2. Push it. The **Make music** workflow (`.github/workflows/make-music.yml`) runs by itself when `tools/songs`, `tools/orchestra.py` or `tools/make_music.py` change, or by hand from the Actions tab. It commits the new OGG files to `public/music/` and `docs/music_report.txt`, and starts the site deploy.
3. Ordinary game changes do not start it.

To run it on a computer: `python tools/orchestra.py out_folder [song names]` (needs numpy, scipy, numba, ffmpeg and fluidsynth).

## What was taken from Skyrim and Stronghold

- Skyrim (Jeremy Soule): string themes, horn calls, a choir on open vowels, long drones, rhythmic ostinatos, static harmony in a bridge, minor modes, taiko and low strings for power.
- Stronghold (Robert Euvino): simple folk harmony, medieval-sounding instruments, one palette for many moods.
