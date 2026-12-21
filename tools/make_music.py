"""
Studio engine for pixelworld's music: instruments, harmony, mix and master, all in code (numpy, scipy, numba; no samples).
The pieces themselves are in tools/pieces.py.

How it is built (and why):
  Harmony    Every bar has a chord. A bass line and three inner voices are worked out by voice leading: each voice moves as little as it can, notes shared by two
             chords are held (not struck again), parallel fifths and octaves are avoided, and the inner voices stay under the tune. The tune is checked against the chords.
  Tuning     Equal temperament, A = 440 Hz, for the guitar, the bells and every tune. Sustained strings and voices lean their thirds and fifths toward just intonation
             (a little, 60 percent), as a real section does, so that held chords are pure. Sections have a few cents of spread; a solo has none.
  Sound      Bowed strings from a wave table with a body resonance, bow noise, a scooped start and a late vibrato; a flute with breath and a chiff; a horn that brightens with
             force; a choir that opens from "oh" to "ah"; a nylon guitar from a plucked-string model with a body; bells; drums.
  Place      Each instrument has its own bus with a high-pass and an EQ, and a place in the room: violins to the left, violas and cellos to the right, the guitar left, the flute
             right, the solo in front, horns and choir behind. Two reverbs (a small room and a hall) are sent in different amounts so the near sounds stay dry and the far ones sit back;
             the reverb return is high-passed and low-passed so it does not cloud the low end.
  Master     Bass in mono, gentle bus compression, a limiter with a true-peak check (never above -1 dBTP), loudness set per piece (game music: about -16 to -19 LUFS), dither to 16 bits.
"""
import os, sys, shutil, subprocess, wave
import numpy as np
import scipy.signal as sg
from numba import njit
from scipy.ndimage import minimum_filter1d, uniform_filter1d

FS = 44100
TAIL = 4.0
rng = np.random.default_rng(1)

def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)

# ------------------------------------------------------------------ filters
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

def eqchain(x, hp=None, peaks=(), lp=None, axis=0):
    if hp:
        b, a = sg.butter(2, hp, 'high', fs=FS)
        x = sg.lfilter(b, a, x, axis=axis)
    for f0, g, q in peaks:
        b, a = biquad_peak(f0, g, q)
        x = sg.lfilter(b, a, x, axis=axis)
    if lp:
        b, a = sg.butter(2, lp, 'low', fs=FS)
        x = sg.lfilter(b, a, x, axis=axis)
    return x

# ------------------------------------------------------------------ oscillators
@njit(cache=True)
def string_loop(x, n_out, delay, g, b):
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
def osc_bank(table, f, n, fs, vib_depth, vib_rate, vib_delay, dets, phases, scoop):
    # a section of players: one wave table, every player a little out of tune and with a vibrato of his own; `scoop` bends the start up from below
    m = table.shape[0]
    out = np.zeros(n)
    nv = dets.shape[0]
    for v in range(nv):
        ph = phases[v]
        d = dets[v]
        vr = vib_rate * (1.0 + 0.06 * v)
        for i in range(n):
            t = i / fs
            vib = 0.0
            if t > vib_delay:
                a = min(1.0, (t - vib_delay) / 0.6)
                vib = vib_depth * a * np.sin(2.0 * np.pi * vr * t + 1.7 * v)
            sc = scoop * np.exp(-t / 0.035)
            ph += f * (1.0 + d + vib + sc) / fs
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

def bandnoise(n, lo, hi):
    b, a = sg.butter(2, [lo, hi], 'band', fs=FS)
    return sg.lfilter(b, a, rng.standard_normal(n))

# ------------------------------------------------------------------ tuning: just intonation, leaned 60 percent (cents above equal temperament)
JI = {3: 0.6 * 15.6, 4: -0.6 * 13.7, 7: 0.6 * 2.0}
def ji_cents(m, root_pc):
    return JI.get((m - root_pc) % 12, 0.0)

# ------------------------------------------------------------------ instruments
BODY = {'violin': [(290, 4, 3), (450, 3, 3), (550, 3, 4), (2300, 4, 2), (3200, 3, 2)],
        'viola': [(220, 4, 3), (400, 3, 3), (700, 2, 3), (2000, 3, 2)],
        'cello': [(100, 4, 3), (190, 3, 3), (380, 3, 3), (1100, 2, 2)]}
CUT = {'violin': 3600, 'viola': 2300, 'cello': 1400}

def bow(f, dur, vel, kind='viola', solo=False, cents=0.0, attack=None, release=None, trem=0.0, vib=None, scoop=None):
    # bowed strings; solo = one player (vibrato, a scoop into the note); otherwise a section of six
    f = f * 2 ** (cents / 1200)
    attack = attack if attack is not None else (0.09 if solo else 0.40)
    release = release if release is not None else (0.22 if solo else 0.60)
    n = int((dur + release + 0.1) * FS)
    t = np.arange(n) / FS
    H = int(min(60, 16000 / f))
    h = np.arange(1, H + 1)
    table = make_table((1.0 / h) / np.sqrt(1 + (h * f / CUT[kind]) ** 4))
    nv = 1 if solo else 6
    dets = np.zeros(1) if solo else rng.normal(0, 0.0017, nv)
    dets = dets - dets.mean()
    depth = (0.0050 if solo else 0.0030) if vib is None else vib
    sc = (-0.006 if solo else -0.002) if scoop is None else scoop
    s = osc_bank(table, f, n, FS, depth, 5.4 if solo else 5.0, 0.35, dets, rng.random(nv), sc)
    s = s + bandnoise(n, 2500, 7000) * 0.012 * np.clip(t / 0.05, 0, 1)
    for f0, g, q in BODY[kind]:
        b, a = biquad_peak(f0, g, q)
        s = sg.lfilter(b, a, s)
    s *= env_of(n, dur, attack, release) * (0.90 + 0.10 * np.sin(np.pi * np.clip(t / max(dur, 0.2), 0, 1)))
    if trem > 0:
        s *= 1 - trem + trem * np.sin(2 * np.pi * 13 * t) ** 2
    return s * vel * 0.30

def flute(f, dur, vel):
    n = int((dur + 0.18) * FS)
    t = np.arange(n) / FS
    vib = 1 + 0.0042 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.3) / 0.4, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vib) / FS
    s = np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph) + 0.02 * np.sin(4 * ph)
    breath = bandnoise(n, 900, 6000) * (0.035 + 0.03 * vel) + bandnoise(n, 2000, 5500) * 0.10 * np.exp(-t / 0.03)
    return (s + breath) * env_of(n, dur, 0.06, 0.16) * vel * 0.45

def horn(f, dur, vel):
    n = int((dur + 0.45) * FS)
    t = np.arange(n) / FS
    H = int(min(50, 12000 / f))
    h = np.arange(1, H + 1)
    dull = make_table((h ** -1.3) / np.sqrt(1 + (h * f / 800) ** 4))
    bright = make_table((h ** -0.8) / np.sqrt(1 + (h * f / 3200) ** 4) * (1 + 0.8 * np.exp(-0.5 * ((h * f - 650) / 250) ** 2)))
    dets = np.array([-0.0015, 0.0015])
    ph = rng.random(2)
    a = osc_bank(dull, f, n, FS, 0.002, 5.0, 0.4, dets, ph, 0.0)
    b = osc_bank(bright, f, n, FS, 0.002, 5.0, 0.4, dets, ph, 0.0)
    mixb = np.clip((t - 0.04) / 0.55, 0, 1) * (0.25 + 0.75 * vel)
    return (a * (1 - mixb) + b * mixb) * env_of(n, dur, 0.11, 0.35) * vel * 0.34

VOW = {('male', 'oh'): ([450, 800, 2400], [90, 120, 240], [1.0, 0.45, 0.15]), ('male', 'ah'): ([650, 1080, 2650], [100, 130, 250], [1.0, 0.55, 0.2]),
       ('female', 'oh'): ([500, 950, 2800], [100, 140, 280], [1.0, 0.5, 0.15]), ('female', 'ah'): ([800, 1200, 2800], [120, 150, 280], [1.0, 0.6, 0.2])}
def choir(f, dur, vel, kind='male', cents=0.0):
    # five singers; the vowel opens from "oh" to "ah"
    f = f * 2 ** (cents / 1200)
    n = int((dur + 0.9) * FS)
    t = np.arange(n) / FS
    H = int(min(40, 7000 / f))
    h = np.arange(1, H + 1)
    tabs = []
    for v in ('oh', 'ah'):
        F, W, G = VOW[(kind, v)]
        amps = 0.025 + sum(g * np.exp(-0.5 * ((h * f - fc) / w) ** 2) for fc, w, g in zip(F, W, G))
        tabs.append(make_table(amps / h ** 0.3))
    dets = rng.normal(0, 0.0022, 5)
    dets = dets - dets.mean()
    ph = rng.random(5)
    a = osc_bank(tabs[0], f, n, FS, 0.0038, 5.2, 0.4, dets, ph, 0.0)
    b = osc_bank(tabs[1], f, n, FS, 0.0038, 5.2, 0.4, dets, ph, 0.0)
    m = np.clip((t - 0.15) / 0.7, 0, 1)
    s = a * (1 - m) + b * m + bandnoise(n, 900, 4200) * 0.018 * np.clip(t / 0.2, 0, 1)
    return s * env_of(n, dur, 0.5, 0.9) * vel * 0.30

def bell(f, dur, vel):
    n = int(3.4 * FS)
    t = np.arange(n) / FS
    s = np.zeros(n)
    for r, a, tau in ((1.0, 1.0, 1.9), (2.0, 0.5, 1.3), (2.99, 0.3, 0.9), (4.17, 0.18, 0.6), (5.43, 0.1, 0.4)):
        if f * r < 9000:
            s += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / tau)
    return s * np.clip(t / 0.003, 0, 1) * vel * 0.18

def bowed_drone(f, dur, vel):
    n = int((dur + 1.4) * FS)
    t = np.arange(n) / FS
    s = np.zeros(n)
    for det in (-0.0015, 0.0, 0.0017):
        ph = 2 * np.pi * f * (1 + det) * t + rng.uniform(0, 6.28)
        for h in range(1, 12):
            if h * f < 6000:
                s += np.sin(h * ph) / h ** 1.2
    s = sg.lfilter(*sg.butter(2, 1200, fs=FS), s)
    env = np.ones(n)
    ia, ir = int(0.9 * FS), int(1.1 * FS)
    env[:ia] = np.sin(np.linspace(0, np.pi / 2, ia)) ** 2
    env[n - ir:] = np.cos(np.linspace(0, np.pi / 2, ir)) ** 2
    return s * env * vel * 0.16

def gnote(f, vel, ring, pick=0.16, rt_scale=1.0):
    n = int(ring * FS)
    per = int(FS / f)
    e = rng.standard_normal(per + 8)
    a = float(np.clip(0.62 - 0.30 * vel, 0.3, 0.6))
    e = sg.lfilter([1 - a], [1, -a], sg.lfilter([1 - a], [1, -a], e))
    p = max(2, int(pick * per))
    e2 = e.copy()
    e2[p:] -= 0.6 * e[:-p]
    e2 /= np.sqrt((e2 ** 2).mean()) + 1e-9
    rt60 = float(np.interp(f, [80, 220, 440, 880, 1600], [3.8, 3.1, 2.5, 1.9, 1.3])) * rt_scale
    g = 10 ** (-3 / (f * rt60))
    b = 0.30 + 0.12 * (1 - vel)
    y = np.zeros(n)
    for df, amp, shift in ((1.0, 1.0, 0), (1.0004, 0.55, per // 3)):
        y += amp * string_loop(np.roll(e2, shift).astype(np.float64), n, FS / (f * df) - b, g, b)
    y /= np.abs(y).max() + 1e-9
    t = np.arange(int(0.035 * FS)) / FS
    y[: len(t)] += rng.standard_normal(len(t)) * np.exp(-t * 200) * 0.05 * vel + np.sin(2 * np.pi * (90 + 25 * vel) * t) * np.exp(-t * 100) * 0.10 * vel
    k = min(n, int(0.4 * FS))
    y[-k:] *= np.linspace(1, 0, k) ** 1.5
    return y * vel

def doum(vel):
    t = np.arange(int(0.55 * FS)) / FS
    ph = 2 * np.pi * np.cumsum(62 + 58 * np.exp(-t * 26)) / FS
    s = np.sin(ph) * np.exp(-t * 8.5) + 0.35 * np.sin(1.58 * ph) * np.exp(-t * 14)
    s += sg.lfilter(*sg.butter(2, 1300, fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 55) * 0.22
    return s * vel

def taiko(vel):
    t = np.arange(int(1.7 * FS)) / FS
    ph = 2 * np.pi * np.cumsum(46 + 66 * np.exp(-t * 20)) / FS
    s = np.sin(ph) * np.exp(-t * 2.8)
    s += 0.4 * np.sin(2 * np.pi * np.cumsum(120 + 50 * np.exp(-t * 16)) / FS) * np.exp(-t * 8)
    s += sg.lfilter(*sg.butter(2, 900, fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 70) * 0.35
    return s * vel * 0.9

def tak(vel):
    t = np.arange(int(0.25 * FS)) / FS
    s = bandnoise(len(t), 1400, 5800) * np.exp(-t * 48) + np.sin(2 * np.pi * 320 * t) * np.exp(-t * 60) * 0.5
    return s * vel * 0.8

def tambourine(vel):
    t = np.arange(int(0.3 * FS)) / FS
    s = sg.lfilter(*sg.butter(2, 6500, 'high', fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 20) * (1 + 0.5 * np.sin(2 * np.pi * 30 * t))
    return s * vel * 0.25

# ------------------------------------------------------------------ harmony
NOTE_PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
QUAL = {'': (0, 4, 7), 'm': (0, 3, 7), 'sus2': (0, 2, 7), 'sus4': (0, 5, 7), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'add9': (0, 4, 7, 2), 'madd9': (0, 3, 7, 2), 'dim': (0, 3, 6)}
def parse_chord(sym):
    root = NOTE_PC[sym[0]]
    i = 1
    if len(sym) > 1 and sym[1] in 'b#':
        root += -1 if sym[1] == 'b' else 1
        i = 2
    return root % 12, QUAL[sym[i:]], sym[i:]

RANGES = [(43, 60), (50, 67), (55, 72)]
def voice_leading(chords, mel_first):
    # for every chord: a bass note and three inner voices, each voice moving as little as it can, no parallel fifths or octaves, inner voices under the tune
    out = []
    prev = None
    for sym, m0 in zip(chords, mel_first):
        root, ivs, q = parse_chord(sym)
        pcs = [(root + i) % 12 for i in ivs]
        need = {pcs[1]} | ({pcs[3]} if len(pcs) > 3 else set())
        bass_c = [p for p in range(34, 51) if p % 12 == root]
        if prev:
            bass = min(bass_c, key=lambda p: abs(p - prev[0]))
        else:
            bass = min(bass_c, key=lambda p: abs(p - 40))
        cands = [[p for p in range(lo, hi + 1) if p % 12 in pcs] for lo, hi in RANGES]
        best, best_cost = None, 1e9
        for a in cands[0]:
            for b in cands[1]:
                if b <= a:
                    continue
                for c in cands[2]:
                    if c <= b or c - a > 19:
                        continue
                    tones = {a % 12, b % 12, c % 12}
                    if not need <= tones:
                        continue
                    cost = 0.0
                    if prev:
                        cost += abs(a - prev[1]) + abs(b - prev[2]) + abs(c - prev[3])
                        cur = (bass, a, b, c)
                        for i in range(4):
                            for j in range(i + 1, 4):
                                d0, d1 = (prev[j] - prev[i]) % 12, (cur[j] - cur[i]) % 12
                                mv_i, mv_j = cur[i] - prev[i], cur[j] - prev[j]
                                if d0 in (0, 7) and d1 in (0, 7) and mv_i != 0 and mv_j != 0 and (mv_i > 0) == (mv_j > 0):
                                    cost += 40
                    else:
                        cost += abs(a - 52) + abs(b - 59) + abs(c - 64)
                    cost += 2.0 * (3 - len(tones))
                    if min(a - bass, 99) < 5:
                        cost += 4
                    cost += 0.15 * abs((a + b + c) / 3 - 59)
                    if m0 is not None:
                        if c > m0 - 2:
                            cost += 3.0 * (c - (m0 - 2))
                        for v in (a, b, c):
                            if abs(v - m0) == 1:
                                cost += 8
                    if cost < best_cost:
                        best, best_cost = (bass, a, b, c), cost
        out.append(best)
        prev = best
    return out

# ------------------------------------------------------------------ the mix
BUS = {  # name: (high-pass, peaks, room send, hall send, level)
    'gtr': (80, [(250, -2, 1.0), (3200, 1.5, 0.9)], 0.10, 0.15, 1.0),
    'flute': (250, [(4500, -1.5, 1.0)], 0.10, 0.30, 1.0),
    'solo': (180, [(300, -2, 1.0), (3000, 1.0, 0.9)], 0.10, 0.30, 1.0),
    'pad': (130, [(300, -2.5, 0.8)], 0.06, 0.38, 1.0),
    'low': (45, [(200, -1, 1.0)], 0.03, 0.12, 1.0),
    'horn': (110, [(350, -2, 1.0)], 0.08, 0.42, 1.0),
    'choir': (140, [(300, -2, 1.0)], 0.10, 0.55, 1.0),
    'bell': (400, [], 0.08, 0.50, 1.0),
    'drone': (40, [], 0.0, 0.20, 1.0),
    'perc': (40, [(400, -2, 1.0)], 0.10, 0.15, 1.0),
}

def room_ir(rt_lo, rt_hi, predelay, taps):
    n = int((rt_lo + 0.4) * FS)
    t = np.arange(n) / FS
    out = np.zeros((n, 2))
    lo_b, lo_a = sg.butter(2, 1400, fs=FS)
    for c in range(2):
        noise = rng.standard_normal(n)
        lo = sg.lfilter(lo_b, lo_a, noise)
        hi = noise - lo
        tail = lo * 10 ** (-3 * t / rt_lo) + 0.7 * hi * 10 ** (-3 * t / rt_hi)
        tail *= np.clip((t - predelay) / 0.05, 0, 1)
        for tap in np.sort(rng.uniform(predelay * 0.6, predelay * 0.6 + taps, 12)):
            tail[int(tap * FS)] += rng.choice([-1, 1]) * 0.9 * (1 - (tap - predelay) / (taps * 2 + 1e-6))
        out[:, c] = tail
    return out / np.sqrt((out ** 2).sum(axis=0))

def conv(sig, ir):
    return np.stack([sg.fftconvolve(sig[:, c], ir[:, c])[: len(sig)] for c in range(2)], axis=1)

@njit(cache=True)
def _compress(x, lvl, ca, cr, thr_db, ratio):
    y = np.empty_like(x)
    env = 0.0
    for i in range(x.shape[0]):
        env = ca * env + (1 - ca) * lvl[i] if lvl[i] > env else cr * env + (1 - cr) * lvl[i]
        db = 20 * np.log10(env + 1e-9)
        gr = 0.0
        if db > thr_db:
            gr = (db - thr_db) * (1 - 1 / ratio)
        g = 10 ** (-gr / 20)
        y[i, 0] = x[i, 0] * g
        y[i, 1] = x[i, 1] * g
    return y

def lufs(x):
    G, Q, fc = 3.999843853973347, 0.7071752369554196, 1681.9744509555319
    b, a = biquad_hshelf(fc, G, Q)
    w = 2 * np.pi * 38.13547087613982 / FS
    al = np.sin(w) / (2 * 0.5003270373253953)
    c = np.cos(w)
    b2 = np.array([(1 + c) / 2, -(1 + c), (1 + c) / 2]) / (1 + al)
    a2 = np.array([1, -2 * c / (1 + al), (1 - al) / (1 + al)])
    y = np.stack([sg.lfilter(b2, a2, sg.lfilter(b, a, x[:, k])) for k in range(2)], axis=1)
    blk, hop = int(0.4 * FS), int(0.1 * FS)
    z = np.array([(y[i:i + blk] ** 2).mean(axis=0).sum() for i in range(0, len(y) - blk, hop)])
    l = -0.691 + 10 * np.log10(z + 1e-12)
    rel = -0.691 + 10 * np.log10(z[l > -70].mean()) - 10
    return -0.691 + 10 * np.log10(z[(l > -70) & (l > rel)].mean())

def true_peak_db(x):
    peak = 0.0
    for i in range(0, len(x), 1 << 20):
        y = sg.resample_poly(x[i:i + (1 << 20)], 4, 1, axis=0)
        peak = max(peak, float(np.abs(y).max()))
    return 20 * np.log10(peak + 1e-12)

def limit(x, ceiling_db, look=0.005):
    c = 10 ** (ceiling_db / 20)
    peak = np.abs(x).max(axis=1)
    g = np.minimum(1.0, c / np.maximum(peak, 1e-9))
    w = int(look * FS)
    g = uniform_filter1d(minimum_filter1d(g, 2 * w + 1), 2 * w + 1)
    return x * g[:, None]

def master(mix, target_lufs):
    m = mix.copy()
    # bass in the middle: the side signal is high-passed
    mid, side = (m[:, 0] + m[:, 1]) / 2, (m[:, 0] - m[:, 1]) / 2
    b, a = sg.butter(2, 140, 'high', fs=FS)
    side = sg.lfilter(b, a, side)
    m = np.stack([mid + side, mid - side], axis=1)
    m = eqchain(m, hp=28, peaks=[(250, -1.2, 0.8), (450, -1.5, 0.7), (3200, 2.0, 0.7)], axis=0)
    b, a = biquad_hshelf(6500, 3.0)
    m = sg.lfilter(b, a, m, axis=0)
    m = _compress(np.ascontiguousarray(m), np.abs(m).max(axis=1), np.exp(-1 / (0.03 * FS)), np.exp(-1 / (0.30 * FS)), -24.0, 2.0)
    m *= 10 ** ((target_lufs - lufs(m)) / 20)
    ceil = -1.3
    for _ in range(3):
        y = limit(m, ceil)
        tp = true_peak_db(y)
        if tp <= -1.0:
            break
        ceil -= (tp + 1.0 + 0.05)
    y *= 10 ** ((target_lufs - lufs(y)) / 20) if abs(lufs(y) - target_lufs) > 0.3 else 1.0
    return y

# ------------------------------------------------------------------ arrangement helpers
def Sec(name, bars, mel=('flute',), mel_b=None, pad=None, padv=0.5, bass=None, bassv=0.6, gtr=None, gtrv=0.6, perc=None, percv=0.6, drone=0.0, bells=0.0, call=False, tamb=False, tai=0.0, dyn=(0.75, 0.85), trem=0.0):
    return dict(name=name, bars=bars, mel=mel, mel_b=mel_b or mel, pad=pad, padv=padv, bass=bass, bassv=bassv, gtr=gtr, gtrv=gtrv, perc=perc, percv=percv,
                drone=drone, bells=bells, call=call, tamb=tamb, tai=tai, dyn=dyn, trem=trem)

PERC = {'lantern': [(0, 'd', 0.45), (2, 't', 0.14), (3, 'd', 0.26), (5, 't', 0.18)], 'fair': [(0, 'd', 0.55), (2, 't', 0.2), (3, 'd', 0.38), (5, 't', 0.26)],
        'march': [(0, 'd', 0.50), (2, 't', 0.38), (3, 'd', 0.40), (5, 't', 0.38)], 'soft': [(0, 'd', 0.28)], 'heart': [(0, 'd', 0.24), (3, 't', 0.05)]}

def check(P):
    # a report on the harmony: tune notes on strong beats that are not in the chord, and the range of the tune
    bad, total = [], 0
    for sec in P['form']:
        for bi, (sym, mel) in enumerate(sec['bars']):
            root, ivs, q = parse_chord(sym)
            pcs = [(root + i) % 12 for i in ivs]
            pos = 0
            for m, d in mel:
                if m is not None:
                    assert m % 12 in P['pcs'], (P['name'], sec['name'], bi, m)
                    if pos in (0, 3):
                        total += 1
                        if m % 12 not in pcs:
                            bad.append((sec['name'], bi, m, sym))
                pos += d
            assert pos in (0, 6), (P['name'], sec['name'], bi, pos)
    return bad, total

def render(P, out_dir, debug=False):
    global rng
    rng = np.random.default_rng(P['seed'])
    form, E0 = P['form'], P['E0']
    bad, total = check(P)
    if debug:
        print(P['name'], 'strong-beat tune notes outside the chord:', len(bad), 'of', total, bad[:6])
    bars = []
    t = 0.0
    k = 0
    for si, sec in enumerate(form):
        nb = len(sec['bars'])
        for bi, (sym, mel) in enumerate(sec['bars']):
            stretch = 1 + P['rubato'] * np.sin(2 * np.pi * k / 18)
            if nb == 8 and bi == 7:
                stretch *= P['lean']
            if sec['name'] == 'intro':
                stretch *= 1.04
            if sec['name'] == 'outro' and bi == nb - 2:
                stretch *= 1.08
            L = 6 * E0 * stretch
            bars.append(dict(si=si, bi=bi, nb=nb, sym=sym, mel=mel, t0=t, L=L, sec=sec))
            t += L
            k += 1
    LENGTH = t
    SIZE = int((LENGTH + TAIL) * FS)
    first = [next((m for m, d in b['mel'] if m is not None), None) for b in bars]
    vo = voice_leading([b['sym'] for b in bars], first)
    B = {k_: np.zeros((SIZE, 2)) for k_ in BUS}

    def put(bus, start, sig, gain, pan):
        i = int(start * FS)
        if i < 0 or i >= SIZE:
            return
        sig = sig[: SIZE - i]
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        B[bus][i:i + len(sig), 0] += sig * gain * l
        B[bus][i:i + len(sig), 1] += sig * gain * r

    def pluck(start, midi, dur, vel, pan, mute=False, spread=0.0):
        vel = float(np.clip(vel * rng.uniform(0.92, 1.08), 0.05, 1.0))
        if midi < 40:
            midi += 12
        ring = float(np.clip(dur * (1.2 if mute else 2.2) + (0.25 if mute else 0.5), 0.5 if mute else 1.2, 1.2 if mute else 3.8))
        put('gtr', start + spread + rng.normal(0, 0.004), gnote(hz(midi), vel, ring, rt_scale=0.3 if mute else 1.0), 0.8, pan)

    def melody_note(ins, start, m, dur, vel, root, nxt):
        legato = 0.05 if nxt else 0.0
        d = dur + legato
        if ins == 'gtr':
            pluck(start, m, dur, 0.95 * vel, 0.12)
        elif ins == 'flute':
            put('flute', start, flute(hz(m), d * 0.97, 0.85 * vel), 0.9, 0.30)
        elif ins in ('violin', 'violin8'):
            mm = m + (12 if ins == 'violin8' else 0)
            put('solo', start, bow(hz(mm), d, 0.85 * vel, 'violin', solo=True), 0.9, -0.12)
        elif ins == 'cello':
            put('solo', start, bow(hz(m - 12), d, 0.85 * vel, 'cello', solo=True), 0.9, 0.2)
        elif ins == 'horn':
            put('horn', start, horn(hz(m - 12), d, 0.9 * vel), 0.9, 0.05)
        elif ins == 'choir':
            put('choir', start, choir(hz(m - 12), d, 0.8 * vel, 'male', ji_cents(m - 12, root)), 0.9, -0.2)
            put('choir', start, choir(hz(m), d, 0.7 * vel, 'female', ji_cents(m, root)), 0.9, 0.2)
        elif ins == 'bell':
            put('bell', start, bell(hz(m + 12), d, 0.8 * vel), 1.0, 0.25)

    pad_open = [None, None, None]
    bass_open = None
    pads = []
    basses = []

    def close_pad(v, end_bar):
        o = pad_open[v]
        if o:
            pads.append((v, o['kind'], o['pitch'], o['root'], bars[o['start']]['t0'], bars[end_bar - 1]['t0'] + bars[end_bar - 1]['L'] - bars[o['start']]['t0'], o['vel']))
            pad_open[v] = None

    for k, b in enumerate(bars):
        sec, t0, L = b['sec'], b['t0'], b['L']
        E = L / 6
        d0, d1 = sec['dyn']
        dv = d0 + (d1 - d0) * (b['bi'] / max(1, b['nb'] - 1))
        bass_p, v1, v2, v3 = vo[k]
        root = parse_chord(b['sym'])[0]
        # the pad: inner voices held across bars when they do not change
        for v, p in enumerate((v1, v2, v3)):
            kind = sec['pad']
            if kind is None:
                close_pad(v, k)
                continue
            o = pad_open[v]
            if o and o['kind'] == kind and o['pitch'] == p and abs(o['vel'] - sec['padv'] * dv) < 0.2:
                continue
            close_pad(v, k)
            pad_open[v] = dict(kind=kind, pitch=p, root=root, start=k, vel=sec['padv'] * dv)
        # the bass
        if sec['bass'] == 'cello':
            if bass_open and bass_open['pitch'] == bass_p:
                bass_open['end'] = k + 1
            else:
                if bass_open:
                    basses.append(bass_open)
                bass_open = dict(pitch=bass_p, start=k, end=k + 1, vel=sec['bassv'] * dv)
        else:
            if bass_open:
                basses.append(bass_open)
                bass_open = None
            if sec['bass'] == 'pluck':
                pluck(t0, bass_p, 3 * E, 0.55 * sec['bassv'] * dv + 0.1, -0.1)
                pluck(t0 + 3 * E, bass_p + (7 if (b['bi'] % 2) else 0), 3 * E, 0.4 * sec['bassv'] * dv, -0.1)
        # the guitar
        g, gv = sec['gtr'], sec['gtrv'] * dv
        if g == 'pick63':
            for pos, p, vv in ((0, bass_p, 0.5), (1, v1, 0.30), (2, v2, 0.32), (3, v3, 0.36), (4, v2, 0.28), (5, v1, 0.26)):
                pluck(t0 + pos * E, p, 2 * E, vv * gv * 1.6, -0.3 + 0.05 * pos)
        elif g == 'pick34':
            for pos, p, vv in ((0, bass_p, 0.5), (1, v2, 0.28), (2, v3, 0.32), (3, v1, 0.34), (4, v3, 0.28), (5, v2, 0.26)):
                pluck(t0 + pos * E, p, 2 * E, vv * gv * 1.6, -0.3 + 0.05 * pos)
        elif g == 'strum':
            for pos, notes, vv in ((0, (bass_p, v1, v2, v3), 0.5), (3, (v3, v2, v1), 0.34), (5, (v2, v3), 0.22)):
                for j, p in enumerate(notes):
                    pluck(t0 + pos * E, p, 1.5 * E, vv * gv * 1.5, -0.3 + 0.04 * j, spread=j * 0.012)
        elif g == 'sparse':
            pluck(t0, bass_p, 3 * E, 0.5 * gv * 1.5, -0.3)
            pluck(t0 + 3 * E, v2, 3 * E, 0.3 * gv * 1.5, -0.25)
        elif g == 'march':
            for pos, p, vv in ((0, bass_p, 0.62), (1, bass_p, 0.26), (2, bass_p + 7, 0.32), (3, bass_p, 0.54), (4, bass_p, 0.26), (5, bass_p + 7, 0.32)):
                pluck(t0 + pos * E, p, E, vv * gv * 1.5, -0.3, mute=True)
        # the tune
        pos = 0.0
        mel = b['mel']
        ins_list = sec['mel'] if b['bi'] < 4 else sec['mel_b']
        for i, (m, d) in enumerate(mel):
            if m is not None:
                nxt = i + 1 < len(mel) and mel[i + 1][0] is not None
                vel = dv * (1.0 if pos in (0, 3) else 0.88)
                for ins in ins_list:
                    melody_note(ins, t0 + pos * E + rng.normal(0, 0.003), m, d * E, vel, root, nxt)
            pos += d
        # horn call and bells
        if sec['call'] and b['bi'] == 0:
            base = bass_p + 24
            q = 0.0
            for iv, dl in ((0, 3), (7, 3), (12, 6)):
                put('horn', t0 + q * E, horn(hz(base + iv), dl * E, 0.8 * dv), 0.9, 0.05)
                q += dl
        if sec['bells'] > 0 and b['bi'] % 2 == 0:
            put('bell', t0, bell(hz(v3 + 12), 3 * E, 0.45 * sec['bells'] * dv), 1.0, 0.25)
        if sec['drone'] > 0:
            tonic = P['tonic']
            put('drone', t0, bowed_drone(hz(tonic), L, 1.0), 0.8 * sec['drone'] * dv, -0.05)
            put('drone', t0, bowed_drone(hz(tonic + 7), L, 0.7), 0.8 * sec['drone'] * dv, 0.05)
        # percussion
        if sec['perc']:
            kind = sec['perc']
            for p, kd, v in PERC[kind]:
                put('perc', t0 + p * E + rng.normal(0, 0.005), (doum if kd == 'd' else tak)(v * sec['percv'] * dv), 0.8, 0.2 if kd == 't' else -0.1)
            if sec['tamb']:
                for p, v in ((2, 0.5), (5, 0.65)):
                    put('perc', t0 + p * E + rng.normal(0, 0.005), tambourine(v), 0.7, 0.4)
        if sec['tai'] > 0:
            for p, v in ((0, 1.0), (3, 0.7)):
                put('perc', t0 + p * E + rng.normal(0, 0.004), taiko(v * sec['tai'] * dv), 0.4, 0.0)
    for v in range(3):
        close_pad(v, len(bars))
    if bass_open:
        basses.append(bass_open)
    # play the held pad notes
    for v, kind, p, root, st, dur, vel in pads:
        if vel <= 0.01:
            continue
        c = ji_cents(p, root)
        if kind in ('str', 'strchoir'):
            ins = ('viola', 'viola', 'violin')[v]
            pan = (0.25, 0.10, -0.40)[v]
            put('pad', st - 0.08, bow(hz(p), dur + 0.1, vel * (0.8 if kind == 'strchoir' else 1.0), ins, cents=c, trem=0.0), 1.0, pan)
        if kind in ('choir', 'strchoir'):
            male = v < 2
            put('choir', st - 0.05, choir(hz(p - (12 if male and p > 62 else 0)), dur + 0.1, vel * 0.8, 'male' if male else 'female', c), 1.0, (-0.3, 0.3, 0.0)[v])
        if kind == 'horn':
            put('horn', st - 0.05, horn(hz(p), dur + 0.1, vel * 0.7), 0.9, (-0.1, 0.1, 0.0)[v])
    for o in basses:
        st, en = bars[o['start']]['t0'], bars[o['end'] - 1]['t0'] + bars[o['end'] - 1]['L']
        put('low', st - 0.04, bow(hz(o['pitch']), en - st + 0.08, o['vel'], 'cello', attack=0.15, release=0.4, vib=0.003), 1.0, 0.3)
    # buses -> sends -> mix
    room = room_ir(0.7, 0.45, 0.008, 0.03)
    hall = room_ir(P['hall'][0], P['hall'][1], 0.024, 0.07)
    dry = np.zeros((SIZE, 2))
    send_r = np.zeros((SIZE, 2))
    send_h = np.zeros((SIZE, 2))
    gains = dict(P.get('bus', {}))
    for name, (hp, peaks, rs, hs, lvl) in BUS.items():
        x = eqchain(B[name], hp, peaks)
        x = x * lvl * gains.get(name, 1.0)
        dry += x
        send_r += x * rs
        send_h += x * hs
        if debug:
            print('  bus', name, round(float(np.sqrt((x ** 2).mean())), 4))
        B[name] = None
    ret = conv(send_r, room) * 0.8 + conv(send_h, hall) * P['hall'][2]
    ret = eqchain(ret, hp=220, lp=7000)
    mix = dry + ret
    loop_n = int(LENGTH * FS)
    loop = mix[:loop_n].copy()
    over = mix[loop_n:]
    loop[: len(over)] += over
    y = master(loop, P['lufs'])
    after, tp = lufs(y), true_peak_db(y)
    dither = (rng.random(y.shape) - rng.random(y.shape)) / 32768
    pcm = np.clip(np.round((y + dither) * 32767), -32768, 32767).astype(np.int16)
    os.makedirs(out_dir, exist_ok=True)
    wav = os.path.join(out_dir, P['name'] + '.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(FS)
        w.writeframes(pcm.tobytes())
    print('%s: %.1f s, %.1f LUFS (target %.1f), true peak %.2f dBTP' % (P['name'], LENGTH, after, P['lufs'], tp), flush=True)
    if shutil.which('ffmpeg'):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '6', os.path.join(out_dir, P['name'] + '.ogg')], check=False)
    else:
        print('ffmpeg not found: convert the wav to ogg by hand')
