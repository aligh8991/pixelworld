"""
Harvest Fair (day, the market and the fair): G Mixolydian, 4/4 with the three-three-two lilt of a jig, lively but not light.

The pulse is a bodhran-like pair of toms and plucked strings (a guitar strumming short chords, a pizzicato bass on root and fifth) grouped 3+3+2, so the bar leans forward instead of marching.
An oboe calls over a cello drone and soft strings, then a solo violin has the tune (the chords G F C G, the flat seventh of Mixolydian); the second time a flute takes a new tune over it and the violin answers underneath in long notes; the chorus lifts to the string
section with the horn an octave below, over Am F C G; a slow break leaves an oboe over a harp and a cello pedal (the same notes, slowed, as a quiet afterthought of the fair);
the last time the violin and the flute play the tune together with a horn line and the timpani, and a flute closes it.

Voice leading: every bar is a bass note and a three-note voicing that moves by steps from the bar before (see the tables).
"""
import orchestra as o


def build():
    S = o.Song('harvest_fair', bpm=108, bar=8, lufs=-16.5, hall=(1.9, 1.0, 0.85), seed=77)

    A = [('G2', 'D4 G4 B4'), ('F2', 'C4 F4 A4'), ('C2', 'C4 E4 G4'), ('G2', 'B3 D4 G4'),
         ('G2', 'B3 D4 G4'), ('F2', 'A3 C4 F4'), ('D2', 'A3 D4 F4'), ('G2', 'B3 D4 G4')]
    B = [('A1', 'C4 E4 A4'), ('F2', 'C4 F4 A4'), ('C2', 'C4 E4 G4'), ('G2', 'B3 D4 G4'),
         ('A1', 'C4 E4 A4'), ('F2', 'C4 F4 A4'), ('G2', 'B3 D4 G4'), ('G2', 'C4 D4 G4')]
    C = [('G2', 'B3 D4 G4'), ('F2', 'A3 C4 F4'), ('G2', 'B3 D4 G4'), ('F2', 'A3 C4 F4'),
         ('A1', 'C4 E4 A4'), ('F2', 'C4 F4 A4'), ('C2', 'C4 E4 G4'), ('G2', 'B3 D4 G4')]
    OUT = [('G2', 'B3 D4 G4'), ('F2', 'A3 C4 F4'), ('C2', 'C4 E4 G4'), ('G2', 'B3 D4 G4')]
    INTRO = [A[0], A[1], A[2], A[3]]

    def split(tab):
        return [b for b, v in tab], [v for b, v in tab]

    def strum(vs, soft=False):
        out = []
        for v in vs:
            x = '+'.join(v.split())
            out.append('%s:3:%s %s:3:mp. %s:2:mp.' % (x, 'mp>.' if soft else 'mf>.', x, x))
        return out

    def bass_pizz(bs):
        out = []
        for b in bs:
            r = o.midi_pitch(b)
            out.append('%s:3 %s:3 %s:2' % (o.pitch_name(r), o.pitch_name(r + 7), o.pitch_name(r)))
        return out

    def toms(n, soft=False):
        return ['k45:3:%s k47:3:p k45:1:p k54:1:p' % ('p' if soft else 'mp')] * n

    def tamb(n):
        return ['k54:1:mp k54:1:pp k54:1:pp k54:1:mp k54:1:pp k54:1:pp k54:1:mp k54:1:pp'] * n

    def harp8(bs, vs):
        out = []
        for b, v in zip(bs, vs):
            v0, v1, v2 = [o.midi_pitch(x) for x in v.split()]
            seq = [o.midi_pitch(b) + 12, v0, v1, v2, v1, v0, v1, v2]
            out.append(' '.join('%s:1%s' % (o.pitch_name(p), ':mf>' if i == 0 else '') for i, p in enumerate(seq)))
        return out

    def timp_bars(bs):
        out = []
        for b in bs:
            r = o.midi_pitch(b)
            r = r + 12 if r < 38 else r
            out.append('%s:4:mf> %s:4:mp' % (o.pitch_name(r), o.pitch_name(r + 7 if r + 7 <= 55 else r - 5)))
        return out

    def rhythm(sec, tab, guitar_vel=64, pizz_vel=62, tom_vel=48, soft=False, tambour=False):
        bs, vs = split(tab)
        sec.add('guitar', strum(vs, soft), vel=guitar_vel)
        sec.add('pizz', bass_pizz(bs), vel=pizz_vel)
        sec.add('toms', toms(sec.n, soft), inst='perc', vel=tom_vel)
        if tambour:
            sec.add('tamb', tamb(sec.n), inst='perc', vel=40)

    # ---- intro: an oboe calls over a cello drone and a soft string pad, the toms and strums join in the last two bars
    s = S.section('intro', 4)
    bsI, vsI = split(INTRO)
    s.add('oboe', ["r:2 B4:2 D5:4", "C5:3 A4:5", "G4:2 C5:2 E5:4", "D5:4 B4:2 D5:2"], vel=62, swell=True)
    s.add('cello_p', o.bass_bars(bsI, size=8, octave=12), inst='cello', role='bass', vel=46, tie=True, swell=True)
    s.add('pad', o.pad_bars(vsI, 8), inst='strings2', vel=36, tie=True, swell=True)
    s.add('guitar', ['r:8', 'r:8'] + strum(vsI[2:], soft=True), vel=54)
    s.add('pizz', ['r:8', 'r:8'] + bass_pizz(bsI[2:]), vel=52)
    s.add('toms', ['r:8', 'r:8'] + toms(2, soft=True), inst='perc', vel=38)

    # ---- A: the solo violin has the tune
    VA = ["B4:1 D5:2 G5:3 F5:1 D5:1", "A5:3 F5:2 C5:1 A4:2", "E5:3 G5:3 C6:2", "B5:2 A5:1 G5:2 D5:3",
          "B4:1 D5:2 G5:3 B5:2", "A5:3 C6:3 A5:2", "D5:1 F5:2 A5:3 G5:1 F5:1", "G5:3 D5:2 B4:3"]
    s = S.section('A', 8)
    bsA0, vsA0 = split(A)
    rhythm(s, A, guitar_vel=60, pizz_vel=60, tom_vel=46)
    s.add('violin', VA, vel=80, swell=True)
    s.add('pad', o.pad_bars(vsA0, 8), inst='strings2', vel=40, tie=True, swell=True)
    s.add('cello_p', o.bass_bars(bsA0, size=8, octave=12), inst='cello', role='bass', vel=48, tie=True, swell=True)

    # ---- A again: a flute has a new tune, the violin answers underneath in long notes
    FA2 = ["G5:2 D5:1 B4:2 D5:3", "F5:3 A5:3 C6:2", "E5:2 G5:1 C6:3 B5:1 G5:1", "D5:3 G5:3 B5:2",
           "D6:3 B5:2 G5:1 D5:2", "C6:2 A5:1 F5:3 A5:2", "A5:3 F5:2 D5:3", "G5:5 r:3"]
    VC2 = ["B4:4 D5:4", "A4:4 C5:4", "G4:4 E5:4", "D5:4 B4:4", "B4:4 G4:4", "A4:4 F4:4", "A4:4 F4:4", "B4:8"]
    s = S.section('A2', 8)
    rhythm(s, A, guitar_vel=66, pizz_vel=64, tom_vel=52, tambour=True)
    s.add('flute', FA2, vel=76)
    s.add('violin', VC2, vel=60, role='counter', swell=True)

    # ---- chorus: the strings sing, the horn doubles an octave below
    MB = ["E5:4 C5:2 A4:2", "F5:3 A5:3 C6:2", "G5:4 E5:2 C5:2", "D5:3 B4:1 D5:2 G5:2",
          "A5:4 E5:2 C5:2", "A5:3 F5:3 C5:2", "B5:4 G5:2 D5:2", "C6:3 B5:1 G5:4"]
    bsB, vsB = split(B)
    s = S.section('chorus', 8)
    rhythm(s, B, guitar_vel=68, pizz_vel=66, tom_vel=56, tambour=True)
    s.add('strings', MB, vel=86, swell=True)
    s.add('horn', o.shift(MB, -12), vel=68, swell=True)
    s.add('pad', o.pad_bars(vsB, 8), inst='strings2', vel=46, tie=True, swell=True)

    # ---- break: an oboe over a harp and a cello pedal
    OB = ["D5:6 B4:2", "A4:4 C5:4", "D5:5 E5:1 D5:2", "C5:4 A4:4", "E5:6 C5:2", "F5:4 A4:4", "G5:4 E5:2 C5:2", "D5:8"]
    bsC, vsC = split(C)
    s = S.section('break', 8)
    s.add('oboe', OB, vel=66, swell=True)
    s.add('harp', harp8(bsC, vsC), vel=58)
    s.add('pad', o.pad_bars(vsC, 8), inst='strings2', vel=40, tie=True, swell=True)
    s.add('cello_p', o.bass_bars(bsC, size=8, octave=12), inst='cello', role='bass', vel=50, tie=True, swell=True)

    # ---- the last time: the violin and the flute together, a horn line under them, the timpani
    HN = ["D4:8", "C4:8", "E4:8", "D4:8", "D4:8", "C4:8", "D4:8", "D4:8"]
    bsA, vsA = split(A)
    s = S.section('A3', 8)
    rhythm(s, A, guitar_vel=70, pizz_vel=68, tom_vel=58, tambour=True)
    s.add('violin', VA, vel=88)
    s.add('flute', VA, vel=72)
    s.add('horn', HN, vel=64, swell=True)
    s.add('timp', timp_bars(bsA), vel=66)

    # ---- outro
    bsO, vsO = split(OUT)
    s = S.section('outro', 4)
    rhythm(s, OUT, guitar_vel=52, pizz_vel=48, tom_vel=36, soft=True)
    s.add('flute', ["B4:3 D5:3 G5:2", "A5:3 F5:3 C5:2", "E5:4 G5:4", "G5:8"], vel=60, swell=True)
    s.add('pad', o.pad_bars(vsO, 8), inst='strings2', vel=34, tie=True, swell=True)
    return S
