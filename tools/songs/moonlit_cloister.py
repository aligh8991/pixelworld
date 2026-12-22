"""
Moonlit Cloister (night, quiet, sacred): A Dorian, slow 4/4, a hush with a long reverberant hall.

A women's-and-men's choir (aahs) sings a chant-like tune over a contrabass pedal and soft strings, a harp lets single notes fall and a tubular bell marks the start of each phrase.
The second tune is for the strings with a cello an octave below, lifted by C G Am Em and D G Em Am (the bright side of the Dorian mode); the middle is a solo cello over harp and trembling strings;
the choir returns with a long horn note under it, and the bell closes it.  Voice leading: each chord is a bass note and a three-note voicing that moves by steps.
"""
import orchestra as o


def build():
    S = o.Song('moonlit_cloister', bpm=72, bar=8, lufs=-18.0, hall=(3.6, 1.7, 1.15), seed=31)

    A = [('A1', 'A3 C4 E4'), ('G2', 'G3 B3 D4'), ('D2', 'F#3 A3 D4'), ('A1', 'E3 A3 C4'),
         ('A1', 'A3 C4 E4'), ('C2', 'G3 C4 E4'), ('G2', 'G3 B3 D4'), ('A1', 'A3 C4 E4')]
    B = [('C2', 'G3 C4 E4'), ('G2', 'G3 B3 D4'), ('A1', 'A3 C4 E4'), ('E2', 'G3 B3 E4'),
         ('D2', 'F#3 A3 D4'), ('G2', 'G3 B3 D4'), ('E2', 'G3 B3 E4'), ('A1', 'A3 C4 E4')]
    INTRO = [A[0], A[1], A[2], A[3]]
    OUT = [('A1', 'A3 C4 E4'), ('G2', 'G3 B3 D4'), ('D2', 'F#3 A3 D4'), ('A1', 'A3 C4 E4')]

    def split(tab):
        return [b for b, v in tab], [v for b, v in tab]

    def harp8(bs, vs, every=1):
        out = []
        for i, (b, v) in enumerate(zip(bs, vs)):
            if i % every:
                out.append('r:8')
                continue
            v0, v1, v2 = [o.midi_pitch(x) for x in v.split()]
            seq = [o.midi_pitch(b) + 12, v0, v1, v2, v1 + 12, v2, v1, v0]
            out.append(' '.join('%s:1%s' % (o.pitch_name(p), ':mf>' if k == 0 else '') for k, p in enumerate(seq)))
        return out

    def support(sec, tab, pad_inst='strings2', pad_vel=40, bass_vel=44, harp_every=0, harp_vel=52):
        bs, vs = split(tab)
        sec.add('pad' if pad_inst == 'strings2' else 'pad_' + pad_inst, o.pad_bars(vs, 8), inst=pad_inst, vel=pad_vel, tie=True, swell=True)
        sec.add('bass', o.bass_bars(bs, size=8), inst='bass', vel=bass_vel, tie=True)
        if harp_every:
            sec.add('harp', harp8(bs, vs, harp_every), vel=harp_vel)

    # ---- intro: a bell, a pedal, a soft pad
    s = S.section('intro', 4)
    support(s, INTRO, pad_vel=34, bass_vel=38)
    s.add('bell', ['A5:8:p', 'r:8', 'E5:8:p', 'r:8'], vel=50)
    s.add('oohs', ['r:8', 'r:8', 'E4:8', 'E4:8'], vel=40, tie=True, swell=True)

    # ---- A: the choir sings the chant
    MA = ["E5:6 D5:2", "B4:4 D5:4", "F#5:4 E5:2 D5:2", "C5:6 A4:2", "A4:2 C5:2 E5:4", "G5:4 E5:2 C5:2", "D5:4 B4:2 G4:2", "A4:8"]
    s = S.section('A', 8)
    support(s, A, pad_vel=40, bass_vel=44, harp_every=2, harp_vel=50)
    s.add('choir', MA, vel=60, swell=True)
    s.add('bell', ['A5:8:p'] + ['r:8'] * 7, vel=46)

    # ---- B: the strings lift the tune, a cello an octave below, the bell at the start and the middle
    MB = ["G5:4 E5:2 C5:2", "B4:2 D5:2 G5:4", "A5:4 E5:2 C5:2", "G5:4 B4:2 E5:2", "F#5:4 A5:2 D5:2", "G5:4 D5:2 B4:2", "E5:4 G5:2 B5:2", "A5:6 E5:2"]
    s = S.section('B', 8)
    support(s, B, pad_vel=44, bass_vel=52, harp_every=1, harp_vel=54)
    s.add('strings', MB, vel=76, swell=True)
    s.add('cello', o.shift(MB, -12), vel=60, swell=True)
    s.add('oohs', o.pad_bars([v for b, v in B], 8), inst='oohs', vel=44, tie=True, swell=True)
    s.add('bell', ['C6:8:p', 'r:8', 'r:8', 'r:8', 'D6:8:p', 'r:8', 'r:8', 'r:8'], vel=46)

    # ---- the middle: a solo cello over a harp and trembling strings
    MC = ["A3:4 C4:2 E4:2", "D4:6 B3:2", "A3:2 D4:2 F#4:4", "E4:6 C4:2", "A3:4 E4:4", "G4:4 E4:2 C4:2", "D4:4 B3:2 G3:2", "A3:8"]
    s = S.section('C', 8)
    support(s, A, pad_inst='trem', pad_vel=34, bass_vel=36, harp_every=1, harp_vel=50)
    s.add('cello', MC, vel=64, swell=True)

    # ---- the choir returns, a horn holds a long note under it
    s = S.section('A2', 8)
    support(s, A, pad_vel=46, bass_vel=48, harp_every=2, harp_vel=52)
    s.add('choir', MA, vel=68, swell=True)
    s.add('horn', ['A2:8', 'G2:8', 'D3:8', 'A2:8', 'A2:8', 'C3:8', 'G2:8', 'A2:8'], vel=52, tie=False, swell=True)
    s.add('bell', ['A5:8:mp'] + ['r:8'] * 7, vel=52)

    # ---- outro: the bell and the choir's last note
    s = S.section('outro', 4)
    support(s, OUT, pad_vel=30, bass_vel=34)
    s.add('oohs', ['E5:8', 'D5:8', 'C5:8', 'A4:8'], vel=46, swell=True)
    s.add('bell', ['A5:8:p', 'r:8', 'E5:8:pp', 'r:8'], vel=40)
    return S
