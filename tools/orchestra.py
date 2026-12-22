"""
The orchestra: songs written as notes (one line per instrument, bar by bar), played by real sampled instruments (a SoundFont, through FluidSynth), mixed and mastered here.

How it works
  1. A song (tools/songs/<name>.py) is a list of sections; in each section every instrument has a line written as bars of notes, for example  "A4:3 F4:1 G4:1 A4:1"  (pitch:length in eighth notes),
     with chords as  "A3+D4+F4:6".  The engine checks that every bar adds up to the length of a bar.
  2. Each instrument is written to its own MIDI file (with expression swells on long notes and a little human timing) and played by FluidSynth with a General MIDI SoundFont: that gives one stem per instrument.
     The best SoundFont that can be fetched is used (MuseScore General, then FluidR3_GM from apt); if none can be played the built-in synthesisers of make_music.py are used instead.
  3. Mix, as it is done for orchestral game music: every stem is set to a common loudness, then placed: a level by role (tune, counter-line, pad, bass), a seat in the orchestra (violins left, cellos and basses right,
     horns right and behind, harp left), a high-pass and a cut where instruments crowd each other, and a send to a room and a hall reverb, larger and later for the instruments that sit further back.
  4. Master: bass in the middle, a gentle EQ, a slow glue compressor, loudness set for the song (about -17 LUFS), a limiter with a true-peak check (never above -1 dBTP), dither to 16 bits.
  Every build writes docs/music_report.txt: the SoundFont used, and for each song its length, loudness, true peak and stem levels.

Run:  python tools/orchestra.py [out_folder] [song names]
"""
import os, sys, re, struct, subprocess, shutil, glob, importlib.util, wave, traceback
import numpy as np
import scipy.signal as sg
import make_music as mm

FS = 44100
PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
DYN = {'pp': 44, 'p': 58, 'mp': 70, 'mf': 82, 'f': 96, 'ff': 110}
REPORT = []
FLUID_OPTS = ['-ni', '-o', 'synth.reverb.active=0', '-o', 'synth.chorus.active=0']

def fluid_run(sf, mid, wav, gain=None, opts=None, timeout=600):
    # play a MIDI file into a WAV file with FluidSynth (no reverb or chorus of its own: the mix adds them)
    if os.path.exists(wav):
        os.remove(wav)
    cmd = ['fluidsynth'] + (FLUID_OPTS if opts is None else opts) + (['-g', str(gain)] if gain else []) + ['-r', str(FS), '-F', wav, sf, mid]
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)

def log(*a):
    s = ' '.join(str(x) for x in a)
    print(s, flush=True)
    REPORT.append(s)

# ------------------------------------------------------------------ writing music
def midi_pitch(n):
    if n[0] == 'k':
        return int(n[1:])          # a raw MIDI number, for the drums
    p, i = PC[n[0]], 1
    while n[i] in '#b':
        p += 1 if n[i] == '#' else -1
        i += 1
    return 12 * (int(n[i:]) + 1) + p

def pitch_name(m):
    return NAMES[m % 12] + str(m // 12 - 1)

def parse_bar(s, size):
    out, t = [], 0.0
    for tok in s.split():
        f = tok.split(':')
        d = float(f[1])
        mods = f[2] if len(f) > 2 else ''
        pitches = [] if f[0] in ('r', '-') else [midi_pitch(x) for x in f[0].split('+')]
        m = re.search(r'(pp|mp|mf|ff|p|f)', mods)
        if pitches:
            out.append((t, d, pitches, DYN[m.group(1)] if m else None, '.' in mods, '>' in mods))
        t += d
    assert abs(t - size) < 1e-6, ('bar does not add up to %g: %s (%g)' % (size, s, t))
    return out

def shift(bars, semitones):
    # the same bars, higher or lower
    out = []
    for b in bars:
        toks = []
        for tok in b.split():
            f = tok.split(':')
            if f[0] not in ('r', '-') and f[0][0] != 'k':
                f[0] = '+'.join(pitch_name(midi_pitch(x) + semitones) for x in f[0].split('+'))
            toks.append(':'.join(f))
        out.append(' '.join(toks))
    return out

def pad_bars(voicings, size=6):
    # a held chord every bar: voicings is a list of 'A3 D4 F4'
    return ['+'.join(v.split()) + ':%g' % size for v in voicings]

def bass_bars(basses, size=6, octave=0):
    return ['%s:%g' % (pitch_name(midi_pitch(b) + octave), size) for b in basses]

def arp_bars(basses, voicings, size=6, up=12):
    # a harp or guitar figure of six eighths on every bar: the bass, then the voices up and down
    out = []
    for b, v in zip(basses, voicings):
        v0, v1, v2 = [midi_pitch(x) for x in v.split()]
        seq = [midi_pitch(b) + up, v0, v1, v2, v1, v0] if size == 6 else [midi_pitch(b) + up, v0, v1, v2]
        out.append(' '.join('%s:1%s' % (pitch_name(p), ':mf>' if i == 0 else '') for i, p in enumerate(seq)))
    return out

def rests(n, size=6):
    return ['r:%g' % size] * n

ROLE = {'flute': 'lead', 'oboe': 'lead', 'violin': 'lead', 'cello': 'lead', 'strings': 'lead', 'horn': 'counter', 'strings2': 'pad', 'trem': 'pad', 'choir': 'choir', 'oohs': 'choir',
        'bass': 'bass', 'harp': 'arp', 'guitar': 'arp', 'pizz': 'arp', 'timp': 'perc', 'perc': 'perc', 'taiko': 'perc', 'bell': 'fx', 'brass': 'counter', 'trumpet': 'lead', 'trombone': 'counter'}

class Song:
    def __init__(s, name, bpm, bar=6, lufs=-17.0, hall=(2.6, 1.3, 1.0), seed=1, rit=None):
        # bpm = quarter notes a minute; a bar is `bar` eighth notes (6 for 6/8 and for 3/4)
        s.name, s.bpm, s.bar, s.lufs, s.hall, s.seed, s.nb, s.parts, s.sections = name, bpm, bar, lufs, hall, seed, 0, {}, []
        s.rit = rit or {}
    def section(s, name, nbars):
        sec = Sec(s, name, nbars)
        s.sections.append((name, sec.start, nbars))
        return sec

class Sec:
    def __init__(s, song, name, n):
        s.song, s.name, s.n, s.start = song, name, n, song.nb
        song.nb += n
    def add(s, key, bars, inst=None, role=None, vel=82, swell=False, tie=False, **opt):
        assert len(bars) == s.n, (s.song.name, s.name, key, len(bars), s.n)
        P = s.song.parts.setdefault(key, dict(inst=inst or key, role=role or ROLE.get(inst or key, 'pad'), notes=[], swell=swell, tie=tie))
        for i, b in enumerate(bars):
            for t, d, ps, v, art, acc in parse_bar(b, s.song.bar):
                base = (s.start + i) * s.song.bar + t
                for p in ps:
                    P['notes'].append([base, d, p, (v if v else vel) + (12 if acc else 0), art])

# ------------------------------------------------------------------ the players: General MIDI program, seat in the orchestra, filters, sends
INST = {
    'flute':    dict(prog=73, pan=-0.12, w=0.30, hp=230, eq=[(4300, -1.5, 1.0)], hall=0.28, room=0.10, pre=0.012, cc1=25),
    'oboe':     dict(prog=68, pan=0.05, w=0.30, hp=230, eq=[(1500, -1.5, 1.0)], hall=0.30, room=0.10, pre=0.012, cc1=25),
    'violin':   dict(prog=40, pan=-0.18, w=0.30, hp=190, eq=[(320, -1.5, 1.0), (3200, 1.0, 1.0)], hall=0.30, room=0.10, pre=0.012, cc1=30),
    'strings':  dict(prog=48, pan=-0.05, w=0.90, hp=150, eq=[(300, -2.0, 1.0), (3000, 1.0, 0.8)], hall=0.40, room=0.06, pre=0.020, cc1=0),
    'strings2': dict(prog=49, pan=0.0, w=1.00, hp=140, eq=[(280, -2.5, 0.9)], hall=0.45, room=0.05, pre=0.024, cc1=0),
    'trem':     dict(prog=44, pan=0.0, w=1.00, hp=150, eq=[(300, -2.0, 1.0)], hall=0.45, room=0.05, pre=0.024, cc1=0),
    'pizz':     dict(prog=45, pan=-0.25, w=0.60, hp=120, eq=[(300, -1.5, 1.0)], hall=0.28, room=0.08, pre=0.016, cc1=0),
    'cello':    dict(prog=42, pan=0.30, w=0.30, hp=60, eq=[(250, -1.0, 1.0)], hall=0.30, room=0.08, pre=0.014, cc1=30),
    'bass':     dict(prog=43, pan=0.40, w=0.0, hp=35, eq=[(200, -1.5, 1.0)], hall=0.10, room=0.02, pre=0.010, cc1=0),
    'harp':     dict(prog=46, pan=-0.35, w=0.50, hp=100, eq=[(250, -1.0, 1.0)], hall=0.30, room=0.10, pre=0.014, cc1=0),
    'guitar':   dict(prog=24, pan=-0.30, w=0.40, hp=90, eq=[(250, -2.0, 1.0)], hall=0.20, room=0.10, pre=0.010, cc1=0),
    'timp':     dict(prog=47, pan=0.05, w=0.50, hp=35, eq=[(350, -2.0, 1.0)], hall=0.45, room=0.05, pre=0.026, cc1=0),
    'taiko':    dict(prog=116, pan=0.0, w=0.60, hp=35, eq=[(300, -2.0, 1.0)], hall=0.40, room=0.05, pre=0.026, cc1=0),
    'choir':    dict(prog=52, pan=0.0, w=1.00, hp=140, eq=[(300, -2.0, 1.0)], hall=0.55, room=0.06, pre=0.030, cc1=0),
    'oohs':     dict(prog=53, pan=0.0, w=1.00, hp=140, eq=[(300, -2.0, 1.0)], hall=0.55, room=0.06, pre=0.030, cc1=0),
    'horn':     dict(prog=60, pan=0.25, w=0.50, hp=90, eq=[(350, -2.0, 1.0)], hall=0.45, room=0.06, pre=0.024, cc1=0),
    'brass':    dict(prog=61, pan=0.20, w=0.60, hp=100, eq=[(350, -2.0, 1.0)], hall=0.42, room=0.06, pre=0.024, cc1=0),
    'trumpet':  dict(prog=56, pan=0.30, w=0.40, hp=180, eq=[(1200, -1.5, 1.0)], hall=0.38, room=0.06, pre=0.024, cc1=0),
    'trombone': dict(prog=57, pan=0.32, w=0.40, hp=80, eq=[(300, -2.0, 1.0)], hall=0.40, room=0.06, pre=0.024, cc1=0),
    'bell':     dict(prog=14, pan=0.35, w=0.50, hp=300, eq=[], hall=0.50, room=0.06, pre=0.020, cc1=0),
    'perc':     dict(prog=0, pan=0.0, w=0.60, hp=40, eq=[(400, -2.0, 1.0)], hall=0.35, room=0.08, pre=0.020, cc1=0, drums=True),
}
ROLE_DB = {'lead': 0.0, 'counter': -4.0, 'pad': -8.5, 'choir': -10.0, 'bass': -6.0, 'arp': -8.0, 'perc': -9.0, 'fx': -9.0}
STEM_RMS_DB = -24.0

# ------------------------------------------------------------------ time: bars with a little breath (rubato) and a lean at the end of a phrase
def bar_times(song):
    unit = 60.0 / song.bpm / 2.0
    starts, t = [], 0.0
    for k in range(song.nb):
        f = 1.0 + 0.010 * np.sin(2 * np.pi * k / 22)
        for name, st, n in song.sections:
            if st <= k < st + n and k == st + n - 1 and n >= 8:
                f *= 1.045
            if name in ('intro', 'outro') and st <= k < st + n:
                f *= 1.03
        f *= song.rit.get(k, 1.0)
        starts.append(t)
        t += song.bar * unit * f
    starts.append(t)
    return np.array(starts), unit

def sec_of(units, song, starts):
    b = np.minimum(int(units // song.bar), song.nb - 1)
    frac = (units - b * song.bar) / song.bar
    return starts[b] + frac * (starts[b + 1] - starts[b])

# ------------------------------------------------------------------ MIDI and the SoundFont
def vlq(n):
    b = [n & 0x7F]
    n >>= 7
    while n:
        b.append((n & 0x7F) | 0x80)
        n >>= 7
    return bytes(reversed(b))

def write_midi(path, events, program, ch, cc1, swell, ppq=960):
    # tempo fixed at 120 quarter notes a minute, so one tick is 1/1920 s; every note carries its own time in seconds
    ev = []
    data0 = b''.join(b'\x00' + bytes([0xB0 | ch, cc, val]) for cc, val in ((7, 100), (10, 64), (91, 0), (93, 0), (1, cc1), (11, 100)))
    for st, du, p, v in events:
        t0, t1 = int(round(st * 1920)), int(round((st + du) * 1920))
        e = int(np.clip(88 + (v - 64) * 0.45, 40, 127))
        if swell and du >= 0.9:
            for k, sh in enumerate((0.74, 0.88, 1.0, 0.97, 0.86)):
                ev.append((t0 + (t1 - t0) * k // 5, 0, bytes([0xB0 | ch, 11, int(np.clip(e * sh, 20, 127))])))
        else:
            ev.append((t0, 0, bytes([0xB0 | ch, 11, e])))
        ev.append((t0, 2, bytes([0x90 | ch, p, int(np.clip(v, 1, 127))])))
        ev.append((t1, 1, bytes([0x80 | ch, p, 0])))
    ev.sort(key=lambda e: (e[0], e[1]))
    tr = b'\x00' + bytes([0xC0 | ch, program]) + data0
    t = 0
    for tick, _, d in ev:
        tr += vlq(tick - t) + d
        t = tick
    tr += b'\x00\xff\x2f\x00'
    meta = b'\x00\xff\x51\x03' + struct.pack('>I', 500000)[1:] + b'\x00\xff\x2f\x00'
    with open(path, 'wb') as f:
        f.write(b'MThd' + struct.pack('>IHHH', 6, 1, 2, ppq) + b'MTrk' + struct.pack('>I', len(meta)) + meta + b'MTrk' + struct.pack('>I', len(tr)) + tr)

SF_CANDIDATES = [
    ('MuseScore_General.sf3', ['https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf3',
                               'https://github.com/musescore/MuseScore/raw/master/share/sound/MuseScore_General.sf3']),
]

def sf_ok(path):
    try:
        with open(path, 'rb') as f:
            h = f.read(12)
        return h[:4] == b'RIFF' and h[8:12] == b'sfbk' and os.path.getsize(path) > 5e6
    except Exception:
        return False

def sf_works(path):
    # play one note with it and see that sound comes out
    try:
        os.makedirs('stems_tmp', exist_ok=True)
        mid, wav = os.path.join('stems_tmp', 'test.mid'), os.path.join('stems_tmp', 'test.wav')
        write_midi(mid, [(0.0, 1.0, 60, 90)], 48, 0, 0, False)
        for opts in (list(FLUID_OPTS), ['-ni']):
            r = fluid_run(path, mid, wav, opts=opts, timeout=300)
            ok = os.path.exists(wav) and np.abs(read_wav(wav)).max() > 0.001
            log('SoundFont test', os.path.basename(path), ' '.join(opts), 'works' if ok else 'does not play: rc %s %s' % (r.returncode, (r.stdout + r.stderr)[-300:]))
            if ok:
                if opts != FLUID_OPTS:
                    FLUID_OPTS[:] = opts
                return True
        return False
    except Exception as e:
        log('SoundFont test', os.path.basename(path), 'failed:', e)
        return False

def find_soundfont():
    if not shutil.which('fluidsynth'):
        log('SoundFont: FluidSynth is not installed; the built-in synthesisers are used')
        return None
    env = os.environ.get('SOUNDFONT')
    if env and sf_ok(env):
        return env
    os.makedirs('sf', exist_ok=True)
    for name, urls in SF_CANDIDATES:
        path = os.path.join('sf', name)
        if sf_ok(path) and sf_works(path):
            return path
        for u in urls:
            r = subprocess.run(['curl', '-L', '--fail', '--silent', '--max-time', '600', '-o', path, u], capture_output=True, text=True)
            log('SoundFont download', u, 'rc', r.returncode, 'size', os.path.getsize(path) if os.path.exists(path) else None)
            if sf_ok(path) and sf_works(path):
                return path
    for p in ('/usr/share/sounds/sf2/FluidR3_GM.sf2', '/usr/share/soundfonts/FluidR3_GM.sf2'):
        if sf_ok(p) and sf_works(p):
            return p
    return None

def read_wav(path):
    with wave.open(path) as w:
        n, ch = w.getnframes(), w.getnchannels()
        d = np.frombuffer(w.readframes(n), dtype=np.int16).reshape(-1, ch) / 32768.0
    return d if ch == 2 else np.repeat(d, 2, axis=1)

def synth_stem(inst, events, size):
    # a stand-in for the SoundFont: the built-in synthesisers of make_music.py
    out = np.zeros(size)
    for st, du, p, v in events:
        f, vel = mm.hz(p), v / 127.0
        if inst in ('flute', 'oboe'):
            y = mm.flute(f, du, vel)
        elif inst == 'violin':
            y = mm.bow(f, du, vel, 'violin', solo=True)
        elif inst in ('strings', 'strings2', 'trem'):
            y = mm.bow(f, du, vel, 'violin' if p > 69 else 'viola')
        elif inst == 'cello':
            y = mm.bow(f, du, vel, 'cello', solo=True)
        elif inst == 'bass':
            y = mm.bow(f, du, vel, 'cello')
        elif inst in ('harp', 'guitar', 'pizz'):
            y = mm.gnote(f, vel, min(3.0, du + 1.5))
        elif inst in ('horn', 'brass', 'trumpet', 'trombone'):
            y = mm.horn(f, du, vel)
        elif inst in ('choir', 'oohs'):
            y = mm.choir(f, du, vel, 'male' if p < 60 else 'female')
        elif inst == 'bell':
            y = mm.bell(f * 2, du, vel)
        elif inst in ('timp', 'taiko'):
            y = mm.taiko(vel)
        else:
            y = mm.doum(vel) if p < 45 else mm.tambourine(vel)
        i = int(st * FS)
        if i < size:
            y = y[: size - i]
            out[i:i + len(y)] += y
    return np.stack([out, out], axis=1)

# ------------------------------------------------------------------ the mix
def place(x, pan, width):
    # a stereo stem: its middle goes to a seat in the orchestra, its sides stay (narrowed)
    mid, side = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2 * width
    a = (pan + 1) * np.pi / 4
    return np.stack([mid * np.cos(a) * np.sqrt(2) + side, mid * np.sin(a) * np.sqrt(2) - side], axis=1)

def active_rms_db(x):
    blk = int(0.05 * FS)
    n = len(x) // blk
    r = np.sqrt((x[: n * blk, 0].reshape(n, blk) ** 2).mean(axis=1) + (x[: n * blk, 1].reshape(n, blk) ** 2).mean(axis=1))
    mx = r.max() + 1e-12
    act = r[r > mx * 10 ** (-40 / 20)]
    return 20 * np.log10(np.sqrt((act ** 2).mean()) + 1e-12)

def render_song(song, out_dir, sf):
    mm.rng = np.random.default_rng(song.seed)
    rng = mm.rng
    starts, unit = bar_times(song)
    length = starts[-1]
    tail = 4.0
    size = int((length + tail) * FS)
    tmp = os.path.join('stems_tmp')
    os.makedirs(tmp, exist_ok=True)
    room = mm.room_ir(0.7, 0.45, 0.008, 0.03)
    hall = mm.room_ir(song.hall[0], song.hall[1], 0.024, 0.07)
    dry = np.zeros((size, 2))
    send_r = np.zeros((size, 2))
    send_h = np.zeros((size, 2))
    ch = 0
    report_stems = []
    for key, P in song.parts.items():
        inst = P['inst']
        cfg = INST[inst]
        notes = sorted(P['notes'], key=lambda n: (n[2], n[0]))
        if P['tie']:
            merged = []
            for n in notes:
                if merged and merged[-1][2] == n[2] and abs(merged[-1][0] + merged[-1][1] - n[0]) < 1e-6 and merged[-1][4] == n[4]:
                    merged[-1][1] += n[1]
                else:
                    merged.append(list(n))
            notes = merged
        ev = []
        for u0, du, p, v, art in notes:
            s0 = sec_of(u0, song, starts)
            s1 = sec_of(u0 + du, song, starts)
            jit = 0.0 if cfg.get('drums') else rng.normal(0, 0.006)
            lead_in = -0.03 if P['role'] in ('pad', 'choir') else 0.0
            dur = (s1 - s0) * (0.5 if art else (0.97 if P['role'] in ('lead', 'counter', 'arp') else 1.0))
            ev.append((max(0.0, s0 + jit + lead_in), dur, p, int(np.clip(v + rng.normal(0, 3), 1, 127))))
        if not ev:
            continue
        end = max(e[0] + e[1] for e in ev) + 2.5
        if sf:
            c = 9 if cfg.get('drums') else (ch if ch != 9 else 10)
            mid, wav = os.path.join(tmp, key + '.mid'), os.path.join(tmp, key + '.wav')
            write_midi(mid, ev, cfg['prog'], c, cfg['cc1'], P['swell'])
            r = fluid_run(sf, mid, wav, gain=0.8, timeout=600)
            if not os.path.exists(wav):
                log('  render failed for', key, r.returncode, (r.stdout + r.stderr)[-300:])
                continue
            x = read_wav(wav)
            os.remove(wav)
            os.remove(mid)
            if len(x) < size:
                x = np.vstack([x, np.zeros((size - len(x), 2))])
            x = x[:size]
        else:
            x = synth_stem(inst, ev, size)
        if not cfg.get('drums'):
            ch += 1
        lvl = active_rms_db(x)
        gain_db = STEM_RMS_DB - lvl + ROLE_DB[P['role']] + P.get('trim', 0.0)
        x = x * 10 ** (gain_db / 20)
        x = mm.eqchain(x, cfg['hp'], cfg['eq'])
        x = place(x, cfg['pan'], cfg['w'])
        dry += x
        pre = int(cfg['pre'] * FS)
        for bus, amt in ((send_r, cfg['room']), (send_h, cfg['hall'])):
            if amt > 0:
                bus[pre:] += x[: size - pre] * amt
        report_stems.append('%s(%s) %+.1f dB' % (key, inst, gain_db))
        del x
    ret = mm.conv(send_r, room) * 0.8 + mm.conv(send_h, hall) * song.hall[2]
    ret = mm.eqchain(ret, hp=200, lp=7500)
    mix = dry + ret
    loop_n = int(length * FS)
    loop = mix[:loop_n].copy()
    over = mix[loop_n:]
    loop[: len(over)] += over
    y = mm.master(loop, song.lufs)
    after, tp = mm.lufs(y), mm.true_peak_db(y)
    dither = (rng.random(y.shape) - rng.random(y.shape)) / 32768
    pcm = np.clip(np.round((y + dither) * 32767), -32768, 32767).astype(np.int16)
    os.makedirs(out_dir, exist_ok=True)
    wavp = os.path.join(out_dir, song.name + '.wav')
    with wave.open(wavp, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(FS)
        w.writeframes(pcm.tobytes())
    log('%s: %.1f s, %d bars, %.1f LUFS (target %.1f), true peak %.2f dBTP, %s' % (song.name, length, song.nb, after, song.lufs, tp, 'SoundFont ' + os.path.basename(sf) if sf else 'built-in synthesisers'))
    log('  stems:', '; '.join(report_stems))
    if shutil.which('ffmpeg'):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wavp, '-c:a', 'libvorbis', '-q:a', '6', os.path.join(out_dir, song.name + '.ogg')], check=False)
    return wavp

def main(args):
    out = os.path.join('public', 'music') if len(args) < 1 else args[0]
    want = args[1:]
    here = os.path.dirname(os.path.abspath(__file__))
    sf = find_soundfont() if not os.environ.get('NO_SF') else None
    log('SoundFont:', sf)
    if sf is None and os.environ.get('REQUIRE_SF'):
        log('No SoundFont can be played here: the new songs are not made (the older pieces stay)')
        try:
            os.makedirs('docs', exist_ok=True)
            with open(os.path.join('docs', 'music_report.txt'), 'w') as f:
                f.write('\n'.join(REPORT) + '\n')
        except Exception:
            pass
        return
    for path in sorted(glob.glob(os.path.join(here, 'songs', '*.py'))):
        name = os.path.splitext(os.path.basename(path))[0]
        if want and name not in want:
            continue
        try:
            spec = importlib.util.spec_from_file_location('song_' + name, path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            render_song(mod.build(), out, sf)
        except Exception:
            log('SONG FAILED', name, traceback.format_exc()[-800:])
    try:
        os.makedirs('docs', exist_ok=True)
        with open(os.path.join('docs', 'music_report.txt'), 'w') as f:
            f.write('\n'.join(REPORT) + '\n')
    except Exception:
        pass

if __name__ == '__main__':
    main(sys.argv[1:])
