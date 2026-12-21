
"""
Lantern Road -- medieval music for pixelworld, for a plucked nylon guitar with recorder, hurdy-gurdy-like drone, frame drum and tambourine.
Made with numpy, scipy and numba only: no samples.

The guitar is a physical model of a string (a waveguide with a loss filter, two slightly detuned strings per note, a pick-position comb, a finger click and thump),
played through a modelled guitar body (the resonances of the air and the top plate) and a stone-hall reverb. The playing is humanised (timing, strength, a tempo that breathes).
The mix goes through an EQ, a soft bus compressor and a limiter, and is set to -16 LUFS (peaks under -1 dBFS), which is the level of game music on a phone.

Run from the folder of the project:  python tools/make_music.py
It writes public/music/lantern_road.wav and, when ffmpeg is installed, public/music/lantern_road.ogg.
"""
import os, sys, shutil, subprocess, wave
import numpy as np
import scipy.signal as sg
from numba import njit
from scipy.ndimage import minimum_filter1d, uniform_filter1d

OUT = os.path.join('public', 'music') if len(sys.argv) < 2 else sys.argv[1]
FS = 44100
E0 = 0.27                      # seconds of one eighth note; a bar of 6/8 lasts 1.62 s (dotted quarter = 74 a minute)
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

def gnote(f, vel, ring, pick=0.16):
    n = int(ring * FS)
    per = int(FS / f)
    e = rng.standard_normal(per + 8)
    a = float(np.clip(0.62 - 0.30 * vel, 0.3, 0.6))      # a harder pluck is brighter
    e = sg.lfilter([1 - a], [1, -a], sg.lfilter([1 - a], [1, -a], e))     # two poles: the spectrum of a finger-plucked nylon string falls steeply
    p = max(2, int(pick * per))
    e2 = e.copy()
    e2[p:] -= 0.6 * e[:-p]                                # where the string is plucked
    e2 /= np.sqrt((e2 ** 2).mean()) + 1e-9
    rt60 = float(np.interp(f, [80, 220, 440, 880, 1600], [3.8, 3.1, 2.5, 1.9, 1.3]))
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

def doum(vel):
    t = np.arange(int(0.55 * FS)) / FS
    ph = 2 * np.pi * np.cumsum(62 + 58 * np.exp(-t * 26)) / FS
    s = np.sin(ph) * np.exp(-t * 8.5) + 0.35 * np.sin(1.58 * ph) * np.exp(-t * 14)
    s += sg.lfilter(*sg.butter(2, 1300, fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 55) * 0.22
    return s * vel

def tak(vel):
    t = np.arange(int(0.25 * FS)) / FS
    s = sg.lfilter(*sg.butter(2, [1400, 5800], 'band', fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 48)
    s += np.sin(2 * np.pi * 320 * t) * np.exp(-t * 60) * 0.5
    return s * vel * 0.8

def tambourine(vel):
    t = np.arange(int(0.3 * FS)) / FS
    s = sg.lfilter(*sg.butter(2, 6500, 'high', fs=FS), rng.standard_normal(len(t))) * np.exp(-t * 20) * (1 + 0.5 * np.sin(2 * np.pi * 30 * t))
    return s * vel * 0.25

# ------------------------------------------------------------------ the piece (D Dorian, 6/8)
# the six notes of each chord from the lowest: root, fifth, then the notes above
CH = {
    'Dm': [38, 45, 53, 57, 62, 65],
    'C':  [36, 43, 52, 55, 60, 64],
    'F':  [41, 48, 57, 60, 65, 69],
    'Am': [45, 52, 57, 60, 64, 69],
    'G':  [43, 50, 55, 59, 62, 67],
}
WHITE = [0, 2, 4, 5, 7, 9, 11]            # D Dorian uses the white keys

def third_below(m):
    octv, pc = divmod(m, 12)
    i = WHITE.index(pc) - 2
    if i < 0:
        i += 7
        octv -= 1
    return octv * 12 + WHITE[i]

A1 = [('Dm', [(69, 2), (74, 1), (77, 3)]), ('Dm', [(76, 2), (74, 1), (72, 3)]), ('C', [(72, 2), (76, 1), (79, 3)]), ('C', [(77, 2), (76, 1), (74, 3)]),
      ('F', [(72, 2), (74, 1), (77, 3)]), ('C', [(76, 1), (74, 1), (72, 1), (71, 1), (72, 1), (74, 1)]), ('Dm', [(69, 3), (72, 1), (74, 1), (76, 1)]), ('Dm', [(74, 6)])]
A2 = [('Dm', [(69, 1), (72, 1), (74, 1), (77, 3)]), ('Dm', [(76, 2), (77, 1), (76, 1), (74, 1), (72, 1)]), ('C', [(72, 1), (74, 1), (76, 1), (79, 3)]), ('C', [(77, 2), (76, 1), (74, 1), (72, 1), (71, 1)]),
      ('F', [(72, 2), (74, 1), (77, 2), (81, 1)]), ('C', [(79, 1), (77, 1), (76, 1), (74, 1), (72, 1), (71, 1)]), ('Dm', [(69, 3), (72, 1), (74, 1), (76, 1)]), ('Dm', [(74, 6)])]
B = [('F', [(81, 3), (79, 1), (77, 1), (79, 1)]), ('C', [(76, 3), (77, 1), (76, 1), (72, 1)]), ('Dm', [(74, 2), (77, 1), (81, 3)]), ('Am', [(76, 3), (72, 1), (69, 2)]),
     ('F', [(77, 2), (81, 1), (84, 3)]), ('C', [(83, 1), (81, 1), (79, 1), (76, 3)]), ('G', [(74, 2), (79, 1), (83, 3)]), ('Dm', [(81, 3), (74, 3)])]
BR = [('Dm', [(74, 3), (76, 3)]), ('Dm', [(77, 3), (76, 3)]), ('C', [(76, 3), (79, 3)]), ('C', [(77, 3), (76, 3)]),
      ('G', [(74, 3), (79, 3)]), ('G', [(83, 3), (79, 3)]), ('Am', [(81, 3), (76, 3)]), ('Dm', [(74, 6)])]
INTRO = [('Dm', []), ('Dm', [(74, 3), (77, 3)]), ('C', [(76, 3), (72, 3)]), ('Dm', [(69, 6)])]
OUTRO = [('Dm', [(74, 3), (72, 3)]), ('C', [(72, 3), (69, 3)]), ('Dm', [(69, 3), (62, 3)]), ('Dm', [])]

# name, bars, accompaniment, dynamics (start, end), harmony guitar, recorder, drone, drums, tambourine
FORM = [
    ('intro', INTRO, 'arp',   (0.55, 0.65), 0, 0, 0, 0.0, 0),
    ('A1',    A1,    'drone', (0.72, 0.78), 0, 0, 0, 0.0, 0),
    ('A2',    A2,    'drone', (0.80, 0.86), 0, 1, 1, 0.5, 0),
    ('B1',    B,     'drone', (0.82, 0.88), 1, 0, 1, 0.65, 0),
    ('B2',    B,     'arp',   (0.88, 0.95), 1, 1, 1, 0.8, 1),
    ('bridge', BR,   'arp',   (0.70, 1.00), 0, 0, 1, 0.0, 0),
    ('A3',    A2,    'strum', (1.00, 1.00), 1, 1, 1, 1.0, 1),
    ('B3',    B,     'arp',   (0.62, 0.55), 0, 1, 0, 0.25, 0),
    ('A4',    A1,    'drone', (0.80, 0.70), 1, 0, 1, 0.4, 0),
    ('outro', OUTRO, 'arp',   (0.55, 0.40), 0, 0, 0, 0.0, 0),
]

# ------------------------------------------------------------------ the time of each bar: the tempo breathes
bars = []
for si, sec in enumerate(FORM):
    for bi in range(len(sec[1])):
        bars.append((si, bi))
T = []
t = 0.0
for k, (si, bi) in enumerate(bars):
    nb = len(FORM[si][1])
    stretch = 1 + 0.012 * np.sin(2 * np.pi * k / 18)
    if nb == 8 and bi == 7:
        stretch *= 1.045                       # the end of a phrase leans back a little
    if FORM[si][0] == 'intro':
        stretch *= 1.06
    if FORM[si][0] == 'outro' and bi == 2:
        stretch *= 1.08
    L = 6 * E0 * stretch
    T.append((t, L))
    t += L
LENGTH = t
SIZE = int((LENGTH + TAIL) * FS)
BUS = {k: np.zeros((SIZE, 2)) for k in ('gtr', 'flute', 'pad', 'perc')}

def put(bus, start, sig, gain, pan):
    i = int(start * FS)
    if i < 0 or i >= SIZE:
        return
    sig = sig[: SIZE - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    BUS[bus][i:i + len(sig), 0] += sig * gain * l
    BUS[bus][i:i + len(sig), 1] += sig * gain * r

def pluck(start, midi, dur, vel, pan, spread=0.0):
    vel = float(np.clip(vel * rng.uniform(0.9, 1.1), 0.05, 1.0))
    ring = float(np.clip(dur * 2.2 + 0.5, 1.2, 3.9))
    put('gtr', start + spread + rng.normal(0, 0.005), gnote(hz(midi), vel, ring), 0.8, pan)

for k, (si, bi) in enumerate(bars):
    name, chords, acc, dyn, harm, rec, drone, drums, tamb = FORM[si]
    chord, melody = chords[bi]
    t0, L = T[k]
    E = L / 6
    nb = len(chords)
    dv = dyn[0] + (dyn[1] - dyn[0]) * (bi / max(1, nb - 1))
    ch = CH[chord]
    # the accompaniment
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
    else:                                       # strum
        for pos, strings, down, v in ((0, range(0, 6), True, 0.5), (2, range(2, 6), False, 0.28), (3, range(0, 6), True, 0.44), (5, range(2, 6), False, 0.26)):
            seq = list(strings) if down else list(strings)[::-1]
            for j, idx in enumerate(seq):
                pluck(t0 + pos * E, ch[idx], 1.5 * E, v * dv * (0.9 if j else 1.0), -0.2 + 0.06 * idx, spread=j * 0.012)
    # the melody (guitar), the second guitar a third below, and the recorder
    pos = 0.0
    for m, d in melody:
        ts = t0 + pos * E + rng.normal(0, 0.004)
        accent = 1.0 if pos == 0 else 0.92
        carry = not (name == 'B3')                 # in B3 the recorder carries the tune alone
        if carry:
            pluck(ts, m, d * E, 0.95 * dv * accent, 0.17)
            if harm:
                pluck(ts + 0.012, third_below(m), d * E, 0.5 * dv, -0.28)
        if rec:
            put('flute', ts + 0.01, recorder(hz(m + (12 if name == 'A3' and m < 77 else 0)), d * E * 0.96, 0.8 * dv), 0.55 if name != 'B3' else 0.8, 0.32)
        pos += d
    # the drone strings
    if drone:
        put('pad', t0, bowed(hz(ch[0] + 12), L, 1.0), 0.42 * dv, -0.05)
        put('pad', t0, bowed(hz(ch[1] + 12), L, 0.8), 0.38 * dv, 0.05)
    # the frame drum and the tambourine, in 6/8
    if drums > 0:
        pat = [(0, 'd', 0.48), (2, 't', 0.16), (3, 'd', 0.28), (5, 't', 0.2)]
        if bi == 7 and drums > 0.5:
            pat = [(0, 'd', 0.48), (2, 't', 0.2), (3, 't', 0.26), (4, 't', 0.3), (5, 't', 0.36)]
        for p, kind, v in pat:
            ts = t0 + p * E + rng.normal(0, 0.006)
            put('perc', ts, doum(v * drums) if kind == 'd' else tak(v * drums), 0.8, -0.22)
        if tamb:
            for p, v in ((2, 0.55), (5, 0.7)):
                put('perc', t0 + p * E + rng.normal(0, 0.005), tambourine(v), 0.8, 0.38)

# ------------------------------------------------------------------ the body of the guitar, and the hall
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
    n = int(3.6 * FS)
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

bir = body_ir()
gtr = np.stack([sg.fftconvolve(BUS['gtr'][:, c], bir)[:SIZE] for c in range(2)], axis=1)
dry = gtr * 1.0 + BUS['flute'] * 0.85 + BUS['pad'] * 1.0 + BUS['perc'] * 0.9
send = gtr * 0.34 + BUS['flute'] * 0.55 + BUS['pad'] * 0.45 + BUS['perc'] * 0.22
wet = conv(send, hall_ir())
mix = dry + wet * 1.0

# a seamless loop: what rings after the end is laid over the start
loop_n = int(LENGTH * FS)
loop = mix[:loop_n].copy()
over = mix[loop_n:]
loop[: len(over)] += over

# ------------------------------------------------------------------ mastering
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

m = eq(loop)
m = np.tanh(m * 1.15) / np.tanh(1.15)
m = compress(np.ascontiguousarray(m), FS, -22.0, 2.2, 0.02, 0.22)
before = lufs(m)
m *= 10 ** ((-16.0 - before) / 20)
m = limit(m)
after = lufs(m)
peak_db = 20 * np.log10(np.abs(m).max())

dither = (rng.random(m.shape) - rng.random(m.shape)) / 32768
pcm = np.clip(np.round((m + dither) * 32767), -32768, 32767).astype(np.int16)
os.makedirs(OUT, exist_ok=True)
wav = os.path.join(OUT, 'lantern_road.wav')
with wave.open(wav, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(FS)
    w.writeframes(pcm.tobytes())
print('seconds %.1f  loudness %.1f LUFS  peak %.2f dBFS  (before limiting %.1f LUFS)' % (LENGTH, after, peak_db, before))
if shutil.which('ffmpeg'):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '5', os.path.join(OUT, 'lantern_road.ogg')], check=False)
else:
    print('ffmpeg not found: convert the wav to ogg by hand')
