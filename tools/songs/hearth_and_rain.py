"""
Hearth and Rain (indoors, a fire, rain on the roof): G major with the lifted fourth, 6/8, slow and warm.

Rain is written in, not laid over: single high harp notes fall at uneven spaces (a fixed pattern, so the song is the same every time) while a nylon guitar fingerpicks the chords, a cello sings the first tune,
an oboe sings it again with more ornament, a violin and the cello an octave below take the bridge (Em C G D Em Am C Dsus), and the oboe and a flute close it.
Voice leading: each chord is a bass note and a three-note voicing that moves by steps.
"""
import random
import orchestra as o


def build():
    S = o.Song('hearth_and_rain', bpm=72, bar=6, lufs=-18.0, hall=(2.2, 1.2, 0.95), seed=63)

    A = [('G2', 'D4 G4 B4'), ('F#2', 'D4 F#4 A4'), ('E2', 'E4 G4 B4'), ('C2', 'E4 G4 C5'),
         ('B1', 'D4 G4 B4'), ('C2', 'E4 G4 B4'), ('A1', 'E4 A4 C5'), ('D2', 'D4 F#4 A4')]
    B = [('E2', 'E4 G4 B4'), ('C2', 'E4 G4 C5'), ('G2', 'D4 G4 B4'), ('D2', 'D4 F#4 A4'),
         ('E2', 'E4 G4 B4'), ('A1', 'E4 A4 C5'), ('C2', 'E4 G4 C5'), ('D2', 'D4 G4 A4')]
    INTRO = [A[0], A[3], A[4], A[7]]
    OUT = [('G2', 'D4 G4 B4'), ('C2', 'E4 G4 C5'), ('D2', 'D4 F#4 A4'), ('G2', 'D4 G4 B4')]

    def split(tab):
        return [b for b, v in tab], [v for b, v in tab]

    rng = random.Random(5)
    pent = ['D6', 'E6', 'G6', 'A6', 'B6']

    def drops(n, density=2):
        out = []
        for _ in range(n):
            k = density + rng.choice([0, 1])
            spots = sorted(rng.sample(range(6), k))
            toks, t = [], 0
            for sp in spots:
                if sp > t:
                    toks.append('r:%d' % (sp - t))
                toks.append('%s:1:pp.' % rng.choice(pent))
                t = sp + 1
            if t < 6:
                toks.append('r:%d' % (6 - t))
            out.append(' '.join(toks))
        return out

    def support(sec, tab, pad_vel=38, bass_vel=0, guitar_vel=0, harp_vel=0, rain=2):
        bs, vs = split(tab)
        sec.add('pad', o.pad_bars(vs), inst='strings2', vel=pad_vel, tie=True, swell=True)
        if bass_vel:
            sec.add('bass', o.bass_bars(bs), inst='bass', vel=bass_vel, tie=True)
        if guitar_vel:
            sec.add('guitar', o.arp_bars(bs, vs, up=0), vel=guitar_vel)
        if harp_vel:
            sec.add('harp', o.arp_bars(bs, vs, up=12), vel=harp_vel)
        if rain:
            sec.add('drops', drops(sec.n, rain), inst='harp', role='fx', vel=40)

    # ---- intro: rain, a guitar, a long cello note
    s = S.section('intro', 4)
    support(s, INTRO, pad_vel=30, guitar_vel=50, rain=2)
    s.add('cello_p', ['G2:6', 'C3:6', 'B2:6', 'D3:6'], inst='cello', role='bass', vel=46, tie=False, swell=True)

    # ---- A: a cello sings the tune
    CA = ["D5:3 B4:2 G4:1", "A4:3 F#4:3", "G4:2 B4:2 E5:2", "E5:3 D5:1 C5:2", "B4:3 D5:3", "E5:4 D5:1 B4:1", "C5:3 A4:1 E4:2", "A4:3 D5:3"]
    s = S.section('A', 8)
    support(s, A, pad_vel=38, bass_vel=44, guitar_vel=56, rain=2)
    s.add('cello', CA, vel=70, swell=True)

    # ---- A again: an oboe, more ornament, the cello now a low pedal
    OA = ["G5:2 D5:1 B4:3", "F#5:3 A5:3", "G5:2 E5:2 B4:2", "E5:2 G5:2 C6:2", "D5:3 G5:3", "E5:2 G5:2 B5:2", "A5:3 E5:1 C5:2", "F#5:3 D5:3"]
    bsA, vsA = split(A)
    s = S.section('A2', 8)
    support(s, A, pad_vel=40, bass_vel=46, guitar_vel=54, rain=2)
    s.add('oboe', OA, vel=68, swell=True)
    s.add('cello_p', o.bass_bars(bsA, octave=12), inst='cello', role='bass', vel=48, tie=True, swell=True)

    # ---- bridge: a violin with the cello an octave below
    VB = ["B4:2 E5:2 G5:2", "G5:3 E5:3", "D5:2 G5:2 B5:2", "A5:3 F#5:3", "G5:3 B5:3", "A5:3 C6:3", "G5:2 E5:2 C5:2", "D5:3 A4:3"]
    s = S.section('B', 8)
    support(s, B, pad_vel=44, bass_vel=52, guitar_vel=52, harp_vel=46, rain=2)
    s.add('violin', VB, vel=72, swell=True)
    s.add('cello', o.shift(VB, -12), vel=58, swell=True)

    # ---- the tune again: the oboe carries the first tune, the harp takes over the picking
    s = S.section('A3', 8)
    support(s, A, pad_vel=42, bass_vel=48, harp_vel=54, rain=3)
    s.add('oboe', CA, vel=66, swell=True)
    s.add('cello', o.shift(CA, -12), vel=50, swell=True)

    # ---- outro
    s = S.section('outro', 4)
    support(s, OUT, pad_vel=30, guitar_vel=46, rain=2)
    s.add('flute', ["D5:3 B4:3", "E5:3 C5:3", "F#5:3 D5:3", "G5:6"], vel=56, swell=True)
    s.add('oboe', ["r:6", "r:6", "r:6", "B4:6"], vel=40, swell=True)
    return S
