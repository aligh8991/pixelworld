"""
Music for pixelworld: five medieval-fantasy pieces, composed, arranged, mixed and mastered in code. No samples.

Palette (after Skyrim and Stronghold): nylon guitar and lute-style strums, solo violin, flute, a string orchestra (violins, violas, cellos, basses), horns,
a choir of men and women, bells, frame drums, tambourine and taiko-style war drums, over bowed drones.

What was taken from the games (see docs/music.md):
  Skyrim (Jeremy Soule): string themes in open octaves, horn calls, an ecclesiastical choir, long drones with the bass and the tune moving apart, rhythmic string ostinatos,
  washes of static harmony, a few themes with many variations, an ABA form whose A "blossoms", minor with the sixth and seventh left natural (Aeolian, Dorian), taiko and low strings for power.
  Stronghold (Robert Euvino): simple folk harmony (no sevenths or ninths), medieval instruments (even where not historically exact), one palette for many moods:
  suspense, serenity, triumph, happiness, chaos.
  Medieval modes: a final and a tenor, a drone on both, step-wise chant, the Phrygian semitone, triple-time dances with a leap (saltarello) and two against three (hemiola).

  lantern_road      day, peace    D Dorian, 6/8, the walking tune of the first piece, now with strings, violin, horn calls and a choir in the bridge
  harvest_fair      day, lively   G Mixolydian, fast 6/8, a saltarello for fiddle, flute and strummed guitar over a stamping tabor
  moonlit_cloister  night         E Phrygian, slow 3/4, a chant for men and women over drones, bells, string washes, a far horn
  iron_banners      war           D Phrygian, a heavy 6/8 march: taiko, string ostinatos, horn stabs and a men's choir
  hearth_and_rain   rain, cosy     F Lydian, 3/4, flowing strings and a finger-picked guitar, a flute, the raised fourth for warmth

Every mix goes through an EQ, a soft bus compressor and a limiter, and is set to its own loudness (about -16 LUFS; quiet at night, strong in war); peaks stay under -1 dBFS.

Run from the folder of the project:
  python tools/make_music.py                      all five pieces into public/music
  python tools/make_music.py out_folder           all five pieces into out_folder
  python tools/make_music.py out_folder iron_banners harvest_fair     only these
Each piece gives a .wav and, when ffmpeg is installed, an .ogg (the file the game plays).
"""
import os, sys, shutil, subprocess, wave
import numpy as np
import scipy.signal as sg
from numba import njit
from scipy.ndimage import minimum_filter1d, uniform_filter1d

FS = 44100
TAIL = 5.0
rng = np.random.default_rng(2026)

def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)

# ------------------------------------------------------------------ the instruments
@njit(cache=True)
def string_loop(x, n_out, delay, g, b):
    # a plucked string: the signal goes round a loop of `delay` samples, loses a little each time (g) and is dulled by a two-point average (b)
    y = np.zeros(n_out)
    prev = 0.0
    for n in range(n_out):
        s = 0.0
        if n < x.shape[0]:
            s = x[n]
        idx = n - delay
        d = 0.0
        if idx >= 0.0:
            i0 = int(idx)
            fr = idx - i0
            d = y[i0] * (1.0 - fr) + y[i0 + 1] * fr
        y[n] = s + g * ((1.0 - b) * d + b * prev)
        prev = d
    return y

@njit(cache=True)
def osc_bank(table, f, n, fs, vib_depth, vib_rate, vib_delay, dets, phases):
    # several voices of one wave table, each a little out of tune and with its own vibrato: a section of players
    m = table.shape[0]
    out = np.zeros(n)
    nv = dets.shape[0]
    for v in range(nv):
        ph = phases[v]
        d = dets[v]
        vr = vib_rate * (1.0 + 0.05 * v)
        for i in range(n):
            t = i / fs
            vib = 0.0
            if t > vib_delay:
                a = min(1.0, (t - vib_delay) / 0.6)
                vib = vib_depth * a * np.sin(2.0 * np.pi * vr * t + v)
            ph += f * (1.0 + d + vib) / fs
            ph -= np.floor(ph)
            x = ph * m
            i0 = int(x)
            fr2 = x - i0
            i1 = i0 + 1
            if i1 >= m:
                i1 = 0
            out[i] += table[i0] * (1.0 - fr2) + table[i1] * fr2
    return out / nv

def make_table(amps):
    # one cycle of a wave from the strengths of its harmonics (1, 2, 3, ...)
    M = 2048
    spec = np.zeros(M // 2 + 1, dtype=complex)
    spec[1: len(amps) + 1] = -1j * amps
    tab = np.fft.irfft(spec, M)
    return tab / (np.abs(tab).max() + 1e-9)

def env_of(n, dur, attack, release):
    t = np.arange(n) / FS
    e = np.clip(t / max(attack, 1e-3), 0, 1) ** 1.5
    tail = np.clip((t - dur) / max(release, 1e-3), 0, 1)
    return e * np.cos(tail * np.pi / 2) ** 2

def gnote(f, vel, ring, pick=0.16, rt_scale=1.0):
    n = int(ring * FS)
    per = int(FS / f)
    e = rng.standard_normal(per + 8)
    a = float(np.clip(0.62 - 0.30 * vel, 0.3, 0.6))      # a harder pluck is brighter
    e = sg.lfilter([1 - a], [1, -a], sg.lfilter([1 - a], [1, -a], e))     # two poles: the spectrum of a finger-plucked nylon string falls steeply
    p = max(2, int(pick * per))
    e2 = e.copy()
    e2[p:] -= 0.6 * e[:-p]                                # where the string is plucked
    e2 /= np.sqrt((e2 ** 2).mean()) + 1e-9
    rt60 = float(np.interp(f, [80, 220, 440, 880, 1600], [3.8, 3.1, 2.5, 1.9, 1.3])) * rt_scale
    g = 10 ** (-3 / (f * rt60))
    b = 0.30 + 0.12 * (1 - vel)
    y = np.zeros(n)
    for df, amp, shift in ((1.0, 1.0, 0), (1.0004, 0.55, per // 3)):
        x = np.roll(e2, shift).astype(np.float64)
        y += amp * string_loop(x, n, FS / (f * df) - b, g, b)
    y /= np.abs(y).max() + 1e-9
    t = np.arange(int(0.035 * FS)) / FS
    y[: len(t)] += rng.standard_normal(len(t)) * np.exp(-t * 200) * 0.05 * vel + np.sin(2 * np.pi * (90 + 25 * vel) * t) * np.exp(-t * 100) * 0.10 * vel
    k = min(n, int(0.4 * FS))
    y[-k:] *= np.linspace(1, 0, k) ** 1.5
    return y * vel

def smooth(n, a, r):
    ia, ir = int(a * FS), int(r * FS)
    env = np.ones(n)
    ia, ir = min(ia, n // 2), min(ir, n // 2)
    env[:ia] = np.sin(np.linspace(0, np.pi / 2, ia)) ** 2
    env[n - ir:] = np.cos(np.linspace(0, np.pi / 2, ir)) ** 2
    return env

def recorder(f, dur, vel):
    n = int((dur + 0.12) * FS)
    t = np.arange(n) / FS
    vib = 1 + 0.0045 * np.sin(2 * np.pi * 5.1 * t) * np.clip((t - 0.15) / 0.5, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vib) / FS
    s = np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.09 * np.sin(3 * ph) + 0.03 * np.sin(4 * ph)
    breath = sg.lfilter(*sg.butter(2, [1200, 5200], 'band', fs=FS), rng.standard_normal(n)) * 0.05
    breath *= np.clip(t / 0.05, 0, 1) * (0.6 + 0.4 * np.exp(-t * 8))
    return (s + breath) * smooth(n, 0.06, 0.12) * vel * 0.5

def bowed(f, dur, vel):
    # a drone on a hurdy-gurdy or a low fiddle
    n = int((dur + 1.2) * FS)
    t = np.arange(n) / FS
    s = np.zeros(n)
    for det in (-0.0028, 0.0, 0.0031):
        ph = 2 * np.pi * f * (1 + det) * t + rng.uniform(0, 6.28)
        for h in range(1, 14):
            if h * f < 8000:
                s += np.sin(h * ph) / h ** 1.15
    s = sg.lfilter(*sg.butter(2, 1500, fs=FS), s)
    s *= 1 + 0.04 * np.sin(2 * np.pi * 4.6 * t)
    return s * smooth(n, 0.7, 0.9) * vel * 0.16

_CUT = {'violin': 3600, 'viola': 2300, 'cello': 1400, 'bass': 520}
def strings(f, dur, vel, kind='viola', attack=0.28, release=0.45, vib=0.0045, trem=0.0, voices=4):
    # a section of bowed strings: a bright saw wave from a wave table, four players a little out of tune, a slow bow and a vibrato that comes in late
    n = int((dur + release + 0.1) * FS)
    H = int(min(60, 16000 / f))
    h = np.arange(1, H + 1)
    amps = (1.0 / h) / np.sqrt(1 + (h * f / _CUT[kind]) ** 4)
    table = make_table(amps)
    dets = np.array([-0.0045, -0.0015, 0.0018, 0.0048])[:voices]
    s = osc_bank(table, f, n, FS, vib, 5.2, 0.25, dets, rng.random(voices))
    s *= env_of(n, dur, attack, release)
    if trem > 0:
        t = np.arange(n) / FS
        s *= 1 - trem + trem * np.sin(2 * np.pi * 14 * t) ** 2
    return s * vel * 0.30

def horn(f, dur, vel):
    # a french horn: dull when soft, bright when it swells
    n = int((dur + 0.45) * FS)
    t = np.arange(n) / FS
    H = int(min(50, 12000 / f))
    h = np.arange(1, H + 1)
    dull = make_table((h ** -1.3) / np.sqrt(1 + (h * f / 800) ** 4))
    bright = make_table((h ** -0.8) / np.sqrt(1 + (h * f / 3200) ** 4) * (1 + 0.8 * np.exp(-0.5 * ((h * f - 650) / 250) ** 2)))
    dets = np.array([-0.002, 0.002])
    ph = rng.random(2)
    a = osc_bank(dull, f, n, FS, 0.002, 5.0, 0.4, dets, ph)
    b = osc_bank(bright, f, n, FS, 0.002, 5.0, 0.4, dets, ph)
    mixb = np.clip((t - 0.04) / 0.55, 0, 1) * (0.25 + 0.75 * vel)
    s = a * (1 - mixb) + b * mixb
    return s * env_of(n, dur, 0.10, 0.35) * vel * 0.34

_VOWEL = {'male': ([600, 1050, 2450], [100, 130, 250], [1.0, 0.55, 0.2]), 'female': ([800, 1200, 2800], [120, 150, 280], [1.0, 0.6, 0.2])}
def choir(f, dur, vel, kind='male'):
    # three singers on an open "ah": the harmonics are shaped by the mouth, the formants of the vowel
    n = int((dur + 0.9) * FS)
    t = np.arange(n) / FS
    H = int(min(40, 7000 / f))
    h = np.arange(1, H + 1)
    F, W, G = _VOWEL[kind]
    amps = 0.025 + sum(g * np.exp(-0.5 * ((h * f - fc) / w) ** 2) for fc, w, g in zip(F, W, G))
    table = make_table(amps / h ** 0.3)
    dets = np.array([-0.0055, 0.0, 0.0065])
    s = osc_bank(table, f, n, FS, 0.0042, 5.2, 0.35, dets, rng.random(3))
    s += sg.lfilter(*sg.butter(2, [900, 4200], 'band', fs=FS), rng.standard_normal(n)) * 0.02 * np.clip(t / 0.2, 0, 1)
    return s * env_of(n, dur, 0.45, 0.8) * vel * 0.30

def bell(f, dur, vel):
    n = int(3.2 * FS)
    t = np.arange(n) / FS
    s = np.zeros(n)
    for r, a, tau in ((1.0, 1.0, 1.9), (2.0, 0.5, 1.3), (2.99, 0.3, 0.9), (4.17, 0.18, 0.6), (5.43, 0.1, 0.4)):
        if f * r < 9000:
            s += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / tau)
    s *= np.clip(t / 0.003, 0, 1)
    return s * vel * 0.18

def doum(vel):
    t = np.arange(int(0.55 * FS)) / FS
    ph = 2 * np.pi * np.cumsum(62 + 58 * np.exp(-t * 26)) / FS
    s = np.sin(ph) * np.exp(-t * 8.5) + 0.35 * np.sin(1.58 * ph) * np.exp(-t * 14)
    s += sg.lfilter(*sg.butter(2, 1300, fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 55) * 0.22
    return s * vel

def taiko(vel):
    # a big war drum: a deep skin that falls in pitch and rings
    t = np.arange(int(1.7 * FS)) / FS
    ph = 2 * np.pi * np.cumsum(44 + 70 * np.exp(-t * 20)) / FS
    s = np.sin(ph) * np.exp(-t * 2.6)
    s += 0.4 * np.sin(2 * np.pi * np.cumsum(120 + 50 * np.exp(-t * 16)) / FS) * np.exp(-t * 8)
    s += sg.lfilter(*sg.butter(2, 900, fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 70) * 0.35
    return s * vel * 0.9

def tak(vel):
    t = np.arange(int(0.25 * FS)) / FS
    s = sg.lfilter(*sg.butter(2, [1400, 5800], 'band', fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 48)
    s += np.sin(2 * np.pi * 320 * t) * np.exp(-t * 60) * 0.5
    return s * vel * 0.8

def tambourine(vel):
    t = np.arange(int(0.3 * FS)) / FS
    s = sg.lfilter(*sg.butter(2, 6500, 'high', fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 20) * (1 + 0.5 * np.sin(2 * np.pi * 30 * t))
    return s * vel * 0.25

# ------------------------------------------------------------------ helpers for writing the pieces
def S(name, bars, acc, dyn, lead=('gtr',), wash=0.0, bass=0.0, ost=0.0, call=0, stab=0.0, trem=0.0, choir=0.0, bells=0.0, flow=0.0, drone=0, drums=0.0, tamb=0, tai=0.0):
    # one section: its bars; the guitar accompaniment (acc); the loudness (dyn) from the first bar to the last; who plays the tune (lead); and the other layers, each 0 (off) to 1:
    # wash = string pads, bass = a cello line, ost = string ostinato, call = horn calls (1 at the start, 2 also at bar 5), stab = horn chords, trem = tremolo in the wash, choir = a held chord,
    # bells, flow = flowing string arpeggios, drone = a bowed drone, drums = frame drum, tamb = tambourine, tai = taiko
    return dict(name=name, bars=bars, acc=acc, dyn=dyn, lead=lead, wash=wash, bass=bass, ost=ost, call=call, stab=stab, trem=trem, choir=choir, bells=bells, flow=flow, drone=drone, drums=drums, tamb=tamb, tai=tai)

# ------------------------------------------------------------------ piece 1: Lantern Road (D Dorian)
# the six notes of each chord from the lowest: root, fifth, then the notes above (open and simple, as Stronghold kept its harmony: no sevenths, no ninths)
LR_CH = {
    'Dm': [38, 45, 53, 57, 62, 65], 'C': [36, 43, 52, 55, 60, 64], 'F': [41, 48, 57, 60, 65, 69], 'Am': [45, 52, 57, 60, 64, 69], 'G': [43, 50, 55, 59, 62, 67],
}
LR_A1 = [('Dm', [(69, 2), (74, 1), (77, 3)]), ('Dm', [(76, 2), (74, 1), (72, 3)]), ('C', [(72, 2), (76, 1), (79, 3)]), ('C', [(77, 2), (76, 1), (74, 3)]),
         ('F', [(72, 2), (74, 1), (77, 3)]), ('C', [(76, 1), (74, 1), (72, 1), (71, 1), (72, 1), (74, 1)]), ('Dm', [(69, 3), (72, 1), (74, 1), (76, 1)]), ('Dm', [(74, 6)])]
LR_A2 = [('Dm', [(69, 1), (72, 1), (74, 1), (77, 3)]), ('Dm', [(76, 2), (77, 1), (76, 1), (74, 1), (72, 1)]), ('C', [(72, 1), (74, 1), (76, 1), (79, 3)]), ('C', [(77, 2), (76, 1), (74, 1), (72, 1), (71, 1)]),
         ('F', [(72, 2), (74, 1), (77, 2), (81, 1)]), ('C', [(79, 1), (77, 1), (76, 1), (74, 1), (72, 1), (71, 1)]), ('Dm', [(69, 3), (72, 1), (74, 1), (76, 1)]), ('Dm', [(74, 6)])]
LR_B = [('F', [(81, 3), (79, 1), (77, 1), (79, 1)]), ('C', [(76, 3), (77, 1), (76, 1), (72, 1)]), ('Dm', [(74, 2), (77, 1), (81, 3)]), ('Am', [(76, 3), (72, 1), (69, 2)]),
        ('F', [(77, 2), (81, 1), (84, 3)]), ('C', [(83, 1), (81, 1), (79, 1), (76, 3)]), ('G', [(74, 2), (79, 1), (83, 3)]), ('Dm', [(81, 3), (74, 3)])]
LR_BR = [('Dm', [(74, 3), (76, 3)]), ('Dm', [(77, 3), (76, 3)]), ('C', [(76, 3), (79, 3)]), ('C', [(77, 3), (76, 3)]),
         ('G', [(74, 3), (79, 3)]), ('G', [(83, 3), (79, 3)]), ('Am', [(81, 3), (76, 3)]), ('Dm', [(74, 6)])]
LR_INTRO = [('Dm', []), ('Dm', [(74, 3), (77, 3)]), ('C', [(76, 3), (72, 3)]), ('Dm', [(69, 6)])]
LR_OUTRO = [('Dm', [(74, 3), (72, 3)]), ('C', [(72, 3), (69, 3)]), ('Dm', [(69, 3), (62, 3)]), ('Dm', [])]

LANTERN = dict(
    name='lantern_road', seed=2026, E0=0.27, CH=LR_CH, pcs=[0, 2, 4, 5, 7, 9, 11], lufs=-16.0, perc='lantern', rubato=0.012, lean=1.045, reverb=(3.4, 1.7, 1.0), pad_oct=12, pad_gain=(0.42, 0.38), bus={},
    form=[
        S('intro', LR_INTRO, 'arp', (0.55, 0.65), lead=('gtr',), wash=0.35, drone=1),
        S('A1', LR_A1, 'drone', (0.72, 0.78), lead=('gtr',), wash=0.45, bass=0.5),
        S('A2', LR_A2, 'drone', (0.80, 0.86), lead=('gtr', 'flute'), wash=0.6, bass=0.7, drone=1, drums=0.5),
        S('B1', LR_B, 'drone', (0.82, 0.88), lead=('gtr', 'harm', 'violin'), wash=0.7, bass=0.8, drone=1, drums=0.65),
        S('B2', LR_B, 'arp', (0.88, 0.95), lead=('flute', 'violin', 'harm'), wash=0.8, bass=0.9, call=1, drone=1, drums=0.8, tamb=1),
        S('bridge', LR_BR, 'arp', (0.70, 1.00), lead=('gtr', 'cello'), wash=0.9, bass=1.0, call=2, choir=0.8, drone=1),
        S('A3', LR_A2, 'strum', (1.00, 1.00), lead=('gtr', 'harm', 'flute8', 'violin8'), wash=1.0, bass=1.0, call=1, choir=0.7, drone=1, drums=1.0, tamb=1),
        S('B3', LR_B, 'arp', (0.62, 0.55), lead=('flute', 'violin'), wash=0.5, drums=0.25),
        S('A4', LR_A1, 'drone', (0.80, 0.70), lead=('gtr', 'harm'), wash=0.6, bass=0.6, drone=1, drums=0.4),
        S('outro', LR_OUTRO, 'arp', (0.55, 0.40), lead=('gtr',), wash=0.35, drone=1),
    ])

# ------------------------------------------------------------------ piece 2: Harvest Fair (G Mixolydian, a saltarello)
# the tune jumps by an octave and falls by step (the saltarello is "the leap"); the second tune plays two against three (a hemiola), which is how medieval dance music kept its feet moving
HF_CH = {
    'G': [43, 50, 55, 59, 62, 67], 'F': [41, 48, 57, 60, 65, 69], 'C': [36, 43, 52, 55, 60, 64], 'Dm': [38, 45, 53, 57, 62, 65], 'Am': [45, 52, 57, 60, 64, 69],
}
HF_A = [('G', [(67, 1), (71, 1), (74, 1), (79, 3)]), ('G', [(77, 1), (76, 1), (74, 1), (71, 3)]), ('F', [(72, 1), (77, 1), (81, 1), (77, 3)]), ('F', [(76, 1), (74, 1), (72, 1), (69, 3)]),
        ('C', [(72, 1), (76, 1), (79, 1), (76, 1), (72, 1), (76, 1)]), ('G', [(74, 2), (71, 1), (74, 3)]), ('Dm', [(77, 1), (76, 1), (74, 1), (72, 1), (71, 1), (69, 1)]), ('G', [(79, 3), (67, 3)])]
HF_B = [('C', [(76, 2), (76, 2), (76, 2)]), ('G', [(74, 2), (71, 2), (74, 2)]), ('Am', [(72, 2), (76, 2), (81, 2)]), ('G', [(79, 2), (76, 2), (74, 2)]),
        ('F', [(77, 2), (77, 2), (81, 2)]), ('C', [(79, 2), (76, 2), (72, 2)]), ('Dm', [(74, 2), (77, 2), (81, 2)]), ('G', [(79, 3), (74, 3)])]
HF_INTRO = [('G', []), ('G', [(67, 3), (74, 3)])]
HF_BREAK = [('G', []), ('F', []), ('C', [(72, 2), (76, 2), (79, 2)]), ('G', [(79, 3), (74, 3)])]
HF_OUTRO = [('G', [(79, 3), (74, 3)]), ('G', [(67, 6)])]

HARVEST = dict(
    name='harvest_fair', seed=1207, E0=0.19, CH=HF_CH, pcs=[0, 2, 4, 5, 7, 9, 11], lufs=-16.0, perc='fair', rubato=0.006, lean=1.02, reverb=(2.2, 1.2, 0.8), pad_oct=12, pad_gain=(0.30, 0.26), bus={'str': 0.8},
    form=[
        S('intro', HF_INTRO, 'strum', (0.7, 0.8), lead=('flute',), drums=0.5),
        S('A1', HF_A, 'strum', (0.82, 0.88), lead=('violin', 'gtr'), wash=0.25, drone=1, drums=0.6),
        S('A2', HF_A, 'strum', (0.88, 0.92), lead=('violin', 'flute', 'harm'), wash=0.35, bass=0.5, drone=1, drums=0.8, tamb=1),
        S('B1', HF_B, 'strum', (0.90, 0.95), lead=('violin', 'flute', 'harm'), wash=0.4, bass=0.6, drone=1, drums=0.9, tamb=1),
        S('A3', HF_A, 'strum', (0.95, 1.00), lead=('violin', 'violin8', 'gtr', 'harm'), wash=0.5, bass=0.7, drone=1, drums=1.0, tamb=1),
        S('B2', HF_B, 'strum', (0.92, 0.96), lead=('violin', 'flute8', 'harm'), wash=0.5, bass=0.7, drone=1, drums=1.0, tamb=1),
        S('break', HF_BREAK, 'drone', (0.8, 0.9), lead=('flute',), wash=0.3, drone=1, drums=0.9, tamb=1),
        S('A4', HF_A, 'strum', (0.95, 1.00), lead=('violin', 'flute8', 'gtr', 'harm'), wash=0.55, bass=0.7, drone=1, drums=1.0, tamb=1),
        S('B3', HF_B, 'strum', (0.95, 1.00), lead=('violin', 'violin8', 'flute', 'harm'), wash=0.55, bass=0.8, drone=1, drums=1.0, tamb=1),
        S('A5', HF_A, 'strum', (0.90, 0.80), lead=('violin', 'flute', 'gtr', 'harm'), wash=0.5, bass=0.6, drone=1, drums=0.7, tamb=1),
        S('outro', HF_OUTRO, 'drone', (0.75, 0.5), lead=('violin', 'gtr'), drums=0.3),
    ])

# ------------------------------------------------------------------ piece 3: Moonlit Cloister (E Phrygian, a chant)
# a church melody: it moves by step, rises to the reciting tone (C, the tenor of the mode) and falls back to the final (E) by the semitone F-E, which is the sound of Phrygian;
# long drones, a bass that moves under them, bells, washes of strings and a far horn (the exploration music of Skyrim)
MC_CH = {
    'Em': [40, 47, 52, 55, 59, 64], 'F': [41, 48, 53, 57, 60, 65], 'Dm': [38, 45, 50, 53, 57, 62], 'Am': [45, 52, 57, 60, 64, 69], 'C': [36, 43, 52, 55, 60, 64],
}
MC_A = [('Em', [(64, 3), (67, 3)]), ('Em', [(69, 4), (67, 2)]), ('Em', [(72, 3), (71, 3)]), ('F', [(65, 3), (64, 3)]),
        ('Em', [(67, 3), (69, 3)]), ('Am', [(72, 3), (74, 3)]), ('F', [(72, 3), (69, 3)]), ('Em', [(64, 6)])]
MC_B = [('Am', [(72, 3), (76, 3)]), ('Dm', [(74, 3), (72, 3)]), ('F', [(69, 2), (72, 2), (77, 2)]), ('Em', [(76, 4), (71, 2)]),
        ('Am', [(72, 3), (69, 3)]), ('Dm', [(74, 3), (77, 3)]), ('F', [(76, 3), (74, 3)]), ('Em', [(64, 6)])]
MC_C = [('Em', [(71, 3), (76, 3)]), ('F', [(77, 3), (76, 3)]), ('Em', [(79, 3), (76, 3)]), ('Dm', [(74, 3), (72, 3)]),
        ('Am', [(72, 3), (76, 3)]), ('F', [(77, 6)]), ('Em', [(76, 3), (71, 3)]), ('Em', [(64, 6)])]
MC_INTRO = [('Em', []), ('Em', [(64, 6)])]
MC_OUTRO = [('Em', [(67, 3), (64, 3)]), ('Em', [])]

CLOISTER = dict(
    name='moonlit_cloister', seed=1313, E0=0.42, CH=MC_CH, pcs=[0, 2, 4, 5, 7, 9, 11], lufs=-18.5, perc='soft', rubato=0.02, lean=1.05, reverb=(5.2, 3.0, 1.5), pad_oct=12, pad_gain=(0.30, 0.26), bus={'choir': 1.25, 'bell': 1.6, 'wood': 1.1},
    form=[
        S('intro', MC_INTRO, 'sparse', (0.45, 0.55), lead=('bell',), wash=0.3, drone=1, bells=0.8),
        S('A1', MC_A, 'sparse', (0.60, 0.68), lead=('choir',), wash=0.45, bass=0.5, drone=1, bells=0.6),
        S('A2', MC_A, 'sparse', (0.68, 0.75), lead=('choir', 'flute'), wash=0.6, bass=0.7, drone=1, bells=0.6),
        S('B1', MC_B, 'sparse', (0.72, 0.80), lead=('choir', 'violin'), wash=0.7, bass=0.8, call=1, drone=1, bells=0.8),
        S('C1', MC_C, 'sparse', (0.78, 0.86), lead=('choir', 'violin8'), wash=0.85, bass=0.9, choir=0.6, drone=1, bells=1.0, call=2),
        S('A3', MC_A, 'sparse', (0.78, 0.82), lead=('choir', 'harm', 'flute'), wash=0.7, bass=0.8, choir=0.5, drone=1, drums=0.25, bells=0.8),
        S('outro', MC_OUTRO, 'sparse', (0.55, 0.35), lead=('bell',), wash=0.3, drone=1, bells=0.8),
    ])

# ------------------------------------------------------------------ piece 4: Iron Banners (D Phrygian, a march)
# D Phrygian has a minor second above the final (D-Eb), the darkest of the church modes; low strings hammer the root, taiko carries the step, the horns stab and call, and men sing the climax
IB_CH = {
    'Dm': [38, 45, 50, 53, 57, 62], 'Eb': [39, 46, 51, 55, 58, 63], 'C': [36, 43, 52, 55, 60, 64], 'Gm': [43, 50, 55, 58, 62, 67], 'Bb': [46, 53, 58, 62, 65, 70],
}
IB_A = [('Dm', [(62, 2), (62, 1), (69, 3)]), ('Eb', [(70, 2), (69, 1), (67, 3)]), ('Dm', [(62, 2), (62, 1), (69, 3)]), ('C', [(72, 2), (70, 1), (69, 3)]),
        ('Gm', [(70, 3), (74, 3)]), ('Eb', [(75, 2), (74, 1), (72, 3)]), ('C', [(70, 2), (69, 1), (67, 1), (65, 1), (63, 1)]), ('Dm', [(62, 3), (69, 3)])]
IB_B = [('Dm', [(74, 3), (77, 3)]), ('Eb', [(75, 3), (77, 3)]), ('Dm', [(81, 3), (77, 3)]), ('C', [(79, 2), (77, 2), (75, 2)]),
        ('Gm', [(74, 2), (77, 2), (82, 2)]), ('Eb', [(81, 3), (79, 3)]), ('C', [(77, 2), (75, 2), (74, 2)]), ('Dm', [(74, 6)])]
IB_C = [('Dm', [(69, 6)]), ('Eb', [(70, 3), (69, 3)]), ('Dm', [(74, 6)]), ('C', [(72, 3), (70, 3)]),
        ('Gm', [(70, 6)]), ('Eb', [(75, 3), (74, 3)]), ('C', [(72, 6)]), ('Dm', [(69, 3), (62, 3)])]
IB_INTRO = [('Dm', []), ('Dm', []), ('Dm', [(62, 3), (69, 3)]), ('Eb', [(70, 3), (69, 3)])]
IB_BREAK = [('Dm', []), ('Eb', []), ('Dm', [(69, 3), (69, 3)]), ('Dm', [(62, 6)])]
IB_OUTRO = [('Dm', [(62, 3), (69, 3)]), ('Dm', [(62, 6)])]

BANNERS = dict(
    name='iron_banners', seed=1415, E0=0.20, CH=IB_CH, pcs=[0, 2, 3, 5, 7, 9, 10], lufs=-14.5, perc='march', rubato=0.004, lean=1.0, reverb=(2.8, 1.4, 0.9), pad_oct=0, pad_gain=(0.16, 0.12), bus={'gtr': 0.8, 'brass': 0.9},
    form=[
        S('intro', IB_INTRO, 'ostinato', (0.55, 0.8), lead=('horn',), ost=0.6, call=1, drone=1, drums=0.7, tai=0.8),
        S('A1', IB_A, 'ostinato', (0.82, 0.88), lead=('horn', 'gtr'), ost=0.8, wash=0.3, drone=1, drums=0.85, tai=0.9),
        S('A2', IB_A, 'ostinato', (0.88, 0.92), lead=('horn', 'violin', 'harm'), ost=0.9, wash=0.5, bass=0.7, stab=0.5, drone=1, drums=0.95, tai=1.0),
        S('B1', IB_B, 'ostinato', (0.92, 0.98), lead=('horn', 'violin8', 'flute8', 'harm'), ost=1.0, wash=0.7, bass=0.9, stab=0.8, choir=0.6, drone=1, drums=1.0, tai=1.0),
        S('C1', IB_C, 'ostinato', (0.70, 0.90), lead=('horn', 'cello'), ost=0.5, wash=0.8, bass=0.9, trem=0.7, choir=0.9, call=2, drone=1, drums=0.6, tai=0.7),
        S('A3', IB_A, 'strum', (0.95, 1.0), lead=('horn', 'violin', 'harm', 'gtr'), ost=1.0, wash=0.8, bass=1.0, stab=1.0, choir=0.8, call=1, drone=1, drums=1.0, tai=1.0),
        S('break', IB_BREAK, 'ostinato', (0.7, 0.95), lead=('horn',), ost=0.9, wash=0.5, trem=0.8, drone=1, drums=1.0, tai=1.0),
        S('B2', IB_B, 'ostinato', (0.95, 1.0), lead=('horn', 'violin8', 'flute8', 'harm'), ost=1.0, wash=0.9, bass=1.0, stab=1.0, trem=0.5, choir=1.0, call=1, drone=1, drums=1.0, tai=1.0),
        S('A4', IB_A, 'ostinato', (0.95, 1.0), lead=('horn', 'violin', 'gtr', 'harm'), ost=1.0, wash=0.8, bass=1.0, stab=1.0, choir=0.9, drone=1, drums=1.0, tai=1.0),
        S('outro', IB_OUTRO, 'ostinato', (0.8, 0.5), lead=('horn',), ost=0.7, wash=0.4, drone=1, drums=0.5, tai=0.8),
    ])

# ------------------------------------------------------------------ piece 5: Hearth and Rain (F Lydian, 3/4)
# F Lydian has a raised fourth (B natural over F): a bright, open colour that suits a warm room; flowing strings in a lush, Bach-like line, a finger-picked guitar and a flute
HR_CH = {
    'F': [41, 48, 57, 60, 65, 69], 'G': [43, 50, 55, 59, 62, 67], 'C': [36, 43, 52, 55, 60, 64], 'Am': [45, 52, 57, 60, 64, 69], 'Dm': [38, 45, 53, 57, 62, 65],
}
HR_A = [('F', [(72, 3), (69, 3)]), ('F', [(65, 2), (69, 2), (72, 2)]), ('G', [(74, 3), (71, 3)]), ('F', [(72, 6)]),
        ('Dm', [(69, 3), (74, 3)]), ('C', [(72, 2), (76, 2), (79, 2)]), ('G', [(77, 3), (74, 3)]), ('F', [(72, 3), (65, 3)])]
HR_B = [('Am', [(76, 3), (72, 3)]), ('Dm', [(74, 3), (77, 3)]), ('F', [(81, 3), (77, 3)]), ('C', [(79, 6)]),
        ('Am', [(76, 3), (81, 3)]), ('Dm', [(77, 3), (74, 3)]), ('G', [(71, 3), (74, 3)]), ('F', [(72, 6)])]
HR_INTRO = [('F', []), ('F', [(72, 3), (69, 3)])]
HR_OUTRO = [('F', [(72, 3), (65, 3)]), ('F', [])]

HEARTH = dict(
    name='hearth_and_rain', seed=1621, E0=0.30, CH=HR_CH, pcs=[0, 2, 4, 5, 7, 9, 11], lufs=-17.0, perc='heart', rubato=0.015, lean=1.045, reverb=(3.4, 1.7, 1.1), pad_oct=12, pad_gain=(0.26, 0.22), bus={},
    form=[
        S('intro', HR_INTRO, 'pick34', (0.5, 0.6), lead=('bell',), wash=0.3, bells=0.6),
        S('A1', HR_A, 'pick34', (0.70, 0.75), lead=('gtr',), wash=0.35, flow=0.5, bass=0.4),
        S('A2', HR_A, 'pick34', (0.75, 0.80), lead=('flute', 'gtr'), wash=0.45, flow=0.7, bass=0.6, drone=1, drums=0.4),
        S('B1', HR_B, 'pick34', (0.80, 0.85), lead=('violin', 'harm'), wash=0.5, flow=0.8, bass=0.7, drone=1, drums=0.5, bells=0.6),
        S('A3', HR_A, 'pick34', (0.82, 0.88), lead=('flute', 'violin8', 'gtr', 'harm'), wash=0.55, flow=1.0, bass=0.8, drone=1, drums=0.5),
        S('B2', HR_B, 'pick34', (0.85, 0.90), lead=('violin', 'flute8', 'harm'), wash=0.6, flow=1.0, bass=0.9, choir=0.4, call=1, drone=1, drums=0.6, bells=0.8),
        S('A4', HR_A, 'pick34', (0.70, 0.55), lead=('flute', 'gtr'), wash=0.4, flow=0.6, bass=0.5, drone=1, drums=0.3),
        S('outro', HR_OUTRO, 'pick34', (0.5, 0.35), lead=('bell',), wash=0.3, bells=0.6),
    ])

PIECES = [LANTERN, HARVEST, CLOISTER, BANNERS, HEARTH]

# ------------------------------------------------------------------ the mix
DRY = {'gtr': 1.0, 'wood': 0.85, 'str': 0.9, 'brass': 0.9, 'choir': 0.9, 'bell': 0.8, 'pad': 1.0, 'perc': 0.9}
SEND = {'gtr': 0.34, 'wood': 0.55, 'str': 0.50, 'brass': 0.50, 'choir': 0.65, 'bell': 0.70, 'pad': 0.45, 'perc': 0.22}

def body_ir():
    n = int(0.25 * FS)
    t = np.arange(n) / FS
    ir = np.zeros(n)
    for f0, gn, tau in ((98, 0.55, 0.13), (190, 0.7, 0.10), (216, 0.6, 0.09), (305, 0.5, 0.08), (402, 0.4, 0.07), (520, 0.3, 0.06), (690, 0.25, 0.05), (1100, 0.15, 0.04), (2000, 0.1, 0.03)):
        ir += gn * np.sin(2 * np.pi * f0 * t + rng.uniform(0, 6.28)) * np.exp(-t / tau)
    ir *= 0.38 / np.sqrt((ir ** 2).sum())
    ir[0] += 1.0
    return ir

def hall_ir(rt_lo=3.2, rt_hi=1.6, predelay=0.022):
    n = int((max(rt_lo, 3.2) + 0.4) * FS)
    t = np.arange(n) / FS
    out = np.zeros((n, 2))
    lo_b, lo_a = sg.butter(2, 1400, fs=FS)
    for c in range(2):
        noise = rng.standard_normal(n)
        lo = sg.lfilter(lo_b, lo_a, noise)
        hi = noise - lo
        tail = lo * 10 ** (-3 * t / rt_lo) + 0.7 * hi * 10 ** (-3 * t / rt_hi)
        tail *= np.clip((t - predelay) / 0.05, 0, 1)
        for tap in np.sort(rng.uniform(0.012, 0.09, 14)):
            tail[int(tap * FS)] += rng.choice([-1, 1]) * 0.9 * (1 - tap * 7)
        out[:, c] = tail
    out /= np.sqrt((out ** 2).sum(axis=0))
    return out

def conv(sig, ir):
    return np.stack([sg.fftconvolve(sig[:, c], ir[:, c if ir.ndim > 1 else 0])[: len(sig)] for c in range(2)], axis=1)

def biquad_peak(f0, gain_db, q):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / FS
    al = np.sin(w) / (2 * q)
    b = np.array([1 + al * A, -2 * np.cos(w), 1 - al * A])
    a = np.array([1 + al / A, -2 * np.cos(w), 1 - al / A])
    return b / a[0], a / a[0]

def biquad_hshelf(f0, gain_db, q=0.707):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / FS
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    sa = 2 * np.sqrt(A) * al
    b = np.array([A * ((A + 1) + (A - 1) * c + sa), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sa)])
    a = np.array([(A + 1) - (A - 1) * c + sa, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sa])
    return b / a[0], a / a[0]

def eq(x):
    for b, a in (sg.butter(2, 32, 'high', fs=FS), biquad_peak(110, -3.5, 0.7), biquad_peak(260, -1.8, 0.9), biquad_peak(2600, 2.2, 0.8), biquad_hshelf(7500, 3.0)):
        x = sg.lfilter(b, a, x, axis=0)
    return x

@njit(cache=True)
def compress(x, fs, thr_db, ratio, att, rel):
    n = x.shape[0]
    y = np.empty_like(x)
    env = 0.0
    ca = np.exp(-1.0 / (att * fs))
    cr = np.exp(-1.0 / (rel * fs))
    for i in range(n):
        lvl = max(abs(x[i, 0]), abs(x[i, 1]))
        env = ca * env + (1 - ca) * lvl if lvl > env else cr * env + (1 - cr) * lvl
        db = 20 * np.log10(env + 1e-9)
        gr = 0.0
        if db > thr_db:
            gr = (db - thr_db) * (1 - 1 / ratio)
        g = 10 ** (-gr / 20)
        y[i, 0] = x[i, 0] * g
        y[i, 1] = x[i, 1] * g
    return y

def lufs(x):
    def k_weight(sig):
        G, Q, fc = 3.999843853973347, 0.7071752369554196, 1681.9744509555319
        b, a = biquad_hshelf(fc, G, Q)
        s = sg.lfilter(b, a, sig)
        w = 2 * np.pi * 38.13547087613982 / FS
        al = np.sin(w) / (2 * 0.5003270373253953)
        c = np.cos(w)
        b2 = np.array([(1 + c) / 2, -(1 + c), (1 + c) / 2]) / (1 + al)
        a2 = np.array([1, -2 * c / (1 + al), (1 - al) / (1 + al)])
        return sg.lfilter(b2, a2, s)
    y = np.stack([k_weight(x[:, c]) for c in range(2)], axis=1)
    blk, hop = int(0.4 * FS), int(0.1 * FS)
    z = np.array([(y[i:i + blk] ** 2).mean(axis=0).sum() for i in range(0, len(y) - blk, hop)])
    l = -0.691 + 10 * np.log10(z + 1e-12)
    z1 = z[l > -70]
    rel = -0.691 + 10 * np.log10(z1.mean()) - 10
    z2 = z[(l > -70) & (l > rel)]
    return -0.691 + 10 * np.log10(z2.mean())

def limit(x, ceiling_db=-1.0, look=0.004):
    c = 10 ** (ceiling_db / 20)
    peak = np.abs(x).max(axis=1)
    g = np.minimum(1.0, c / np.maximum(peak, 1e-9))
    w = int(look * FS)
    g = minimum_filter1d(g, 2 * w + 1)
    g = uniform_filter1d(g, 2 * w + 1)
    return x * g[:, None]

def third_below(m, pcs):
    # two steps down the scale of the piece
    octv, pc = divmod(m, 12)
    i = pcs.index(pc) - 2
    if i < 0:
        i += len(pcs)
        octv -= 1
    return octv * 12 + pcs[i]

def render(P, out_dir, debug=False):
    global rng
    rng = np.random.default_rng(P['seed'])
    E0, CH, pcs, form = P['E0'], P['CH'], P['pcs'], P['form']
    # every note of every tune must belong to the mode, and every bar must have six eighths
    for sec in form:
        for chord, melody in sec['bars']:
            assert sum(d for _, d in melody) in (0, 6), (P['name'], sec['name'], melody)
            for m, _ in melody:
                assert m % 12 in pcs, (P['name'], sec['name'], m)
    bars = [(si, bi) for si, sec in enumerate(form) for bi in range(len(sec['bars']))]
    T = []
    t = 0.0
    for k, (si, bi) in enumerate(bars):
        sec = form[si]
        nb = len(sec['bars'])
        stretch = 1 + P['rubato'] * np.sin(2 * np.pi * k / 18)
        if nb == 8 and bi == 7:
            stretch *= P['lean']                    # the end of a phrase leans back a little
        if sec['name'] == 'intro':
            stretch *= 1.06
        if sec['name'] == 'outro' and bi == len(sec['bars']) - 2:
            stretch *= 1.08
        L = 6 * E0 * stretch
        T.append((t, L))
        t += L
    LENGTH = t
    SIZE = int((LENGTH + TAIL) * FS)
    BUS = {k: np.zeros((SIZE, 2)) for k in DRY}

    def put(bus, start, sig, gain, pan):
        i = int(start * FS)
        if i < 0 or i >= SIZE:
            return
        sig = sig[: SIZE - i]
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        BUS[bus][i:i + len(sig), 0] += sig * gain * l
        BUS[bus][i:i + len(sig), 1] += sig * gain * r

    def pluck(start, midi, dur, vel, pan, spread=0.0, mute=False):
        vel = float(np.clip(vel * rng.uniform(0.9, 1.1), 0.05, 1.0))
        if mute:
            ring = float(np.clip(dur * 1.2 + 0.25, 0.5, 1.2))
            put('gtr', start + spread + rng.normal(0, 0.005), gnote(hz(midi), vel, ring, rt_scale=0.3), 0.8, pan)
        else:
            ring = float(np.clip(dur * 2.2 + 0.5, 1.2, 3.9))
            put('gtr', start + spread + rng.normal(0, 0.005), gnote(hz(midi), vel, ring), 0.8, pan)

    kind = P['perc']
    for k, (si, bi) in enumerate(bars):
        sec = form[si]
        name, acc, dyn = sec['name'], sec['acc'], sec['dyn']
        drone, drums, tamb = sec['drone'], sec['drums'], sec['tamb']
        chord, melody = sec['bars'][bi]
        t0, L = T[k]
        E = L / 6
        nb = len(sec['bars'])
        dv = dyn[0] + (dyn[1] - dyn[0]) * (bi / max(1, nb - 1))
        ch = CH[chord]
        # the guitar accompaniment
        if acc == 'drone':
            plan = [(0, 0, 0.50), (2, 3, 0.30), (3, 1, 0.38), (5, 2, 0.30)]
            if bi % 2 == 1:
                plan.append((1, 4, 0.2))
            for pos, idx, v in plan:
                pluck(t0 + pos * E, ch[idx], 2 * E, v * dv, -0.18 + 0.05 * idx)
        elif acc == 'arp':
            order = [0, 2, 3, 4, 3, 2] if bi % 2 == 0 else [0, 3, 4, 5, 4, 3]
            for pos, idx in enumerate(order):
                pluck(t0 + pos * E, ch[idx], 2 * E, (0.5 if pos == 0 else 0.36) * dv, -0.18 + 0.05 * idx)
        elif acc == 'strum':
            for pos, strings_, down, v in ((0, range(0, 6), True, 0.5), (2, range(2, 6), False, 0.28), (3, range(0, 6), True, 0.44), (5, range(2, 6), False, 0.26)):
                seq = list(strings_) if down else list(strings_)[::-1]
                for j, idx in enumerate(seq):
                    pluck(t0 + pos * E, ch[idx], 1.5 * E, v * dv * (0.9 if j else 1.0), -0.2 + 0.06 * idx, spread=j * 0.012)
        elif acc == 'ostinato':                  # muted low strings: the root hammered, the fifth between
            for pos, idx, v in ((0, 0, 0.62), (1, 0, 0.28), (2, 1, 0.34), (3, 0, 0.55), (4, 0, 0.28), (5, 1, 0.34)):
                pluck(t0 + pos * E, ch[idx], E, v * dv, -0.15 + 0.05 * idx, mute=True)
            if bi % 2 == 0:
                pluck(t0, ch[2], 2 * E, 0.3 * dv, -0.05)
        elif acc == 'pick34':                    # finger-picking in three: bass, then the notes above, as in a lullaby
            for pos, idx, v in ((0, 0, 0.5), (1, 4, 0.26), (2, 2, 0.30), (3, 1, 0.38), (4, 3, 0.28), (5, 5, 0.24)):
                pluck(t0 + pos * E, ch[idx], 2 * E, v * dv, -0.2 + 0.06 * idx)
        elif acc == 'sparse':                    # the guitar only marks the drone and lets the voices sing
            pluck(t0, ch[0], 3 * E, 0.45 * dv, -0.18)
            pluck(t0 + 3 * E, ch[1], 3 * E, 0.32 * dv, -0.12)
            if bi % 2 == 1:
                pluck(t0 + 4.5 * E, ch[5], 1.5 * E, 0.2 * dv, 0.1)
        # the tune: each player named in `lead` plays it
        pos = 0.0
        for m, d in melody:
            ts = t0 + pos * E + rng.normal(0, 0.004)
            accent = 1.0 if pos == 0 else 0.92
            for ld in sec['lead']:
                if ld == 'gtr':
                    pluck(ts, m, d * E, 0.95 * dv * accent, 0.17)
                elif ld == 'harm':
                    pluck(ts + 0.012, third_below(m, pcs), d * E, 0.5 * dv, -0.28)
                elif ld in ('flute', 'flute8'):
                    put('wood', ts + 0.01, recorder(hz(m + (12 if ld == 'flute8' else 0)), d * E * 0.96, 0.8 * dv), 0.55, 0.32)
                elif ld in ('violin', 'violin8'):
                    put('wood', ts, strings(hz(m + (12 if ld == 'violin8' else 0)), d * E * 1.0, 0.8 * dv * accent, 'violin', attack=0.06, release=0.22, vib=0.006, voices=2), 0.8, 0.28)
                elif ld == 'cello':
                    put('str', ts, strings(hz(m - 12), d * E, 0.8 * dv, 'cello', attack=0.1, release=0.3, voices=3), 0.9, -0.3)
                elif ld == 'horn':
                    put('brass', ts, horn(hz(m - 12), d * E, 0.9 * dv * accent), 0.9, 0.0)
                elif ld == 'choir':
                    put('choir', ts, choir(hz(m - 12), d * E * 0.98, 0.8 * dv, 'male'), 1.0, -0.15)
                    put('choir', ts, choir(hz(m), d * E * 0.98, 0.7 * dv, 'female'), 0.9, 0.15)
                elif ld == 'bell':
                    put('bell', ts, bell(hz(m + 12), d * E, 0.8 * dv), 1.0, 0.1)
            pos += d
        # string washes: the harmony held under the tune (the middle notes of the chord, open, as Skyrim holds its static harmonies)
        if sec['wash'] > 0:
            w = sec['wash'] * dv
            tr = sec['trem']
            put('str', t0 - 0.08, strings(hz(ch[2]), L * 1.03, 0.55 * w, 'viola', attack=0.22, release=0.5, trem=tr), 1.0, -0.3)
            put('str', t0 - 0.08, strings(hz(ch[3]), L * 1.03, 0.55 * w, 'viola', attack=0.22, release=0.5, trem=tr), 1.0, -0.1)
            put('str', t0 - 0.08, strings(hz(ch[4]), L * 1.03, 0.50 * w, 'violin', attack=0.22, release=0.5, trem=tr), 1.0, 0.25)
        # a cello line under the drone: the root, then the fifth (the bass and the drone move apart)
        if sec['bass'] > 0:
            b = sec['bass'] * dv
            put('str', t0 - 0.03, strings(hz(ch[0]), 3 * E * 1.02, 0.8 * b, 'cello', attack=0.12, release=0.4, voices=3), 1.0, -0.35)
            put('str', t0 + 3 * E - 0.03, strings(hz(ch[1]), 3 * E * 1.02, 0.65 * b, 'cello', attack=0.12, release=0.4, voices=3), 1.0, -0.35)
        # string ostinato: short, hammered notes on the root and the fifth, an octave up
        if sec['ost'] > 0:
            o = sec['ost'] * dv
            for p_, idx, v in ((0, 0, 0.9), (1, 0, 0.45), (2, 1, 0.55), (3, 0, 0.8), (4, 0, 0.45), (5, 1, 0.55)):
                put('str', t0 + p_ * E, strings(hz(ch[idx] + 12), 0.8 * E, v * o * 0.8, 'cello', attack=0.012, release=0.07, vib=0.0, voices=3), 0.85, -0.2)
        # flowing strings: a line of notes that never stops, up and down the chord
        if sec['flow'] > 0:
            fl = sec['flow'] * dv
            for p_, idx in enumerate((2, 3, 4, 5, 4, 3)):
                put('str', t0 + p_ * E, strings(hz(ch[idx]), 1.8 * E, (0.55 if p_ == 0 else 0.38) * fl, 'violin' if idx >= 4 else 'viola', attack=0.05, release=0.28, vib=0.003, voices=3), 0.9, -0.3 + 0.12 * p_)
        # horn calls (the root, the fifth, the octave) at the start of a section, and horn chords on the beat
        if (sec['call'] >= 1 and bi == 0) or (sec['call'] >= 2 and bi == 4):
            base = ch[0] + 24
            q = 0.0
            for iv, dl in ((0, 3), (7, 3), (12, 6)):
                put('brass', t0 + q * E, horn(hz(base + iv), dl * E, 0.85 * dv), 1.0, 0.0)
                q += dl
        if sec['stab'] > 0:
            for p_ in (0, 3):
                for iv in (12, 19, 24):
                    put('brass', t0 + p_ * E, horn(hz(ch[0] + iv), 1.8 * E, 0.7 * sec['stab'] * dv), 0.8, 0.0)
        # a held chord for the choir
        if sec['choir'] > 0:
            c_ = sec['choir'] * dv
            put('choir', t0 - 0.05, choir(hz(ch[0] + 12), L * 1.05, 0.7 * c_, 'male'), 0.9, -0.2)
            put('choir', t0 - 0.05, choir(hz(ch[1] + 12), L * 1.05, 0.6 * c_, 'male'), 0.8, 0.0)
            put('choir', t0 - 0.05, choir(hz(ch[4]), L * 1.05, 0.55 * c_, 'female'), 0.8, 0.2)
        # bells on the first beat of every second bar
        if sec['bells'] > 0 and bi % 2 == 0:
            put('bell', t0, bell(hz(ch[5] + 12), 3 * E, 0.5 * sec['bells'] * dv), 1.0, 0.15)
            if sec['bells'] > 0.7:
                put('bell', t0 + 3 * E, bell(hz(ch[4] + 12), 3 * E, 0.35 * sec['bells'] * dv), 1.0, -0.15)
        # the drone strings (a bowed fiddle or hurdy-gurdy on the final and the fifth)
        if drone:
            oct_ = P['pad_oct']
            put('pad', t0, bowed(hz(ch[0] + oct_), L, 1.0), P['pad_gain'][0] * dv, -0.05)
            put('pad', t0, bowed(hz(ch[1] + oct_), L, 0.8), P['pad_gain'][1] * dv, 0.05)
        # the frame drum and the tambourine, and taiko
        if drums > 0:
            if kind == 'lantern':
                pat = [(0, 'd', 0.48), (2, 't', 0.16), (3, 'd', 0.28), (5, 't', 0.2)]
                if bi == 7 and drums > 0.5:
                    pat = [(0, 'd', 0.48), (2, 't', 0.2), (3, 't', 0.26), (4, 't', 0.3), (5, 't', 0.36)]
            elif kind == 'fair':
                pat = [(0, 'd', 0.55), (2, 't', 0.2), (3, 'd', 0.38), (5, 't', 0.26), (1, 't', 0.08), (4, 't', 0.1)]
                if bi == 7:
                    pat = [(0, 'd', 0.55), (2, 't', 0.24), (3, 't', 0.3), (4, 't', 0.34), (5, 'd', 0.5)]
            elif kind == 'march':
                pat = [(0, 'd', 0.50), (1, 'd', 0.14), (2, 't', 0.38), (3, 'd', 0.40), (4, 'd', 0.14), (5, 't', 0.38)]
                if bi == 7:
                    pat = [(0, 'd', 0.50), (2, 't', 0.34), (3, 'd', 0.40), (4, 't', 0.44), (5, 'd', 0.46)]
            elif kind == 'soft':
                pat = [(0, 'd', 0.32), (4, 'd', 0.12)]
            else:                                # heart: a slow pulse, like something warm and far
                pat = [(0, 'd', 0.26), (3, 't', 0.05)]
            for p, kd, v in pat:
                ts = t0 + p * E + rng.normal(0, 0.006)
                put('perc', ts, doum(v * drums) if kd == 'd' else tak(v * drums), 0.8, -0.22)
            if tamb:
                tp = ((2, 0.55), (5, 0.7)) if kind != 'fair' else ((1, 0.25), (2, 0.55), (4, 0.3), (5, 0.7))
                for p, v in tp:
                    put('perc', t0 + p * E + rng.normal(0, 0.005), tambourine(v), 0.8, 0.38)
        if sec['tai'] > 0:
            ta = sec['tai']
            hits = [(0, 1.0), (3, 0.7)]
            if bi == 7:
                hits += [(4, 0.45), (5, 0.9)]
            for p, v in hits:
                put('perc', t0 + p * E + rng.normal(0, 0.004), taiko(v * ta * dv), 0.42, 0.0)

    # the body of the guitar, and the hall
    bir = body_ir()
    BUS['gtr'] = np.stack([sg.fftconvolve(BUS['gtr'][:, c], bir)[:SIZE] for c in range(2)], axis=1)
    rt_lo, rt_hi, wet_gain = P['reverb']
    scale = {k: P['bus'].get(k, 1.0) for k in DRY}
    dry = sum(BUS[k] * DRY[k] * scale[k] for k in DRY)
    send = sum(BUS[k] * SEND[k] * scale[k] for k in DRY)
    if debug:
        print({k: round(float(np.sqrt((BUS[k] ** 2).mean()) * DRY[k] * scale[k]), 4) for k in DRY})
    wet = conv(send, hall_ir(rt_lo, rt_hi))
    mix = dry + wet * wet_gain

    # a seamless loop: what rings after the end is laid over the start
    loop_n = int(LENGTH * FS)
    loop = mix[:loop_n].copy()
    over = mix[loop_n:]
    loop[: len(over)] += over

    # mastering
    m = eq(loop)
    m = np.tanh(m * 1.15) / np.tanh(1.15)
    m = compress(np.ascontiguousarray(m), FS, -22.0, 2.2, 0.02, 0.22)
    before = lufs(m)
    m *= 10 ** ((P['lufs'] - before) / 20)
    m = limit(m)
    after = lufs(m)
    peak_db = 20 * np.log10(np.abs(m).max())
    dither = (rng.random(m.shape) - rng.random(m.shape)) / 32768
    pcm = np.clip(np.round((m + dither) * 32767), -32768, 32767).astype(np.int16)
    os.makedirs(out_dir, exist_ok=True)
    wav = os.path.join(out_dir, P['name'] + '.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(FS)
        w.writeframes(pcm.tobytes())
    print('%s: %.1f s, %.1f LUFS (target %.1f), peak %.2f dBFS' % (P['name'], LENGTH, after, P['lufs'], peak_db), flush=True)
    if shutil.which('ffmpeg'):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '5', os.path.join(out_dir, P['name'] + '.ogg')], check=False)
    else:
        print('ffmpeg not found: convert the wav to ogg by hand')

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--debug']
    out = os.path.join('public', 'music') if len(args) < 1 else args[0]
    want = args[1:]
    for piece in PIECES:
        if not want or piece['name'] in want:
            render(piece, out, debug='--debug' in sys.argv)
