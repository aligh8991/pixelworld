"""
Iron Banners (war, the army marches): D minor with the flat second (Eb) and an open A, 4/4 at 126.

Low and hard, but written, not just loud: a staccato string ostinato on the chord roots drives the bar, a taiko and a bass drum play 3+3+2 under it, the horn and trombone state a stern, wide tune
over Dm Dm Bb C Dm Bb Eb A (the Eb and the bare A fifth give it the threat); the second time the strings carry it and the trombone doubles low; the chorus lifts to a trumpet and horn over Bb C Dm Dm Bb C Eb A
with a male-and-female choir holding the notes; a break leaves the choir and tremolo strings over a slow heartbeat; the last chorus has everything and a cymbal; a final bar of timpani closes it.
Voice leading: each chord is a bass note and a three-note voicing that moves by steps.
"""
import orchestra as o


def build():
    S = o.Song('iron_banners', bpm=126, bar=8, lufs=-15.5, hall=(2.3, 1.2, 0.9), seed=19)

    A = [('D2', 'A3 D4 F4'), ('D2', 'A3 D4 F4'), ('Bb1', 'Bb3 D4 F4'), ('C2', 'G3 C4 E4'),
         ('D2', 'A3 D4 F4'), ('Bb1', 'Bb3 D4 F4'), ('Eb2', 'Bb3 Eb4 G4'), ('A1', 'A3 E4 A4')]
    B = [('Bb1', 'Bb3 D4 F4'), ('C2', 'G3 C4 E4'), ('D2', 'A3 D4 F4'), ('D2', 'A3 D4 F4'),
         ('Bb1', 'Bb3 D4 F4'), ('C2', 'G3 C4 E4'), ('Eb2', 'Bb3 Eb4 G4'), ('A1', 'A3 E4 A4')]
    K = [('D2', 'A3 D4 F4'), ('G2', 'Bb3 D4 G4'), ('Bb1', 'Bb3 D4 F4'), ('A1', 'A3 E4 A4'),
         ('D2', 'A3 D4 F4'), ('G2', 'Bb3 D4 G4'), ('Eb2', 'Bb3 Eb4 G4'), ('A1', 'A3 E4 A4')]
    OUT = [('D2', 'A3 D4 F4'), ('D2', 'A3 D4 F4'), ('D2', 'A3 D4 F4'), ('D2', 'A3 D4 F4')]
    INTRO = [A[0], A[1], A[2], A[3]]

    def split(tab):
        return [b for b, v in tab], [v for b, v in tab]

    def ostinato(bs, soft=False):
        out = []
        for b in bs:
            r = o.midi_pitch(b) + 12
            n = [r, r, r + 7, r, r, r + 7, r + 12, r + 7]
            toks = []
            for i, p in enumerate(n):
                toks.append('%s:1:%s' % (o.pitch_name(p), ('mf>.' if i in (0, 3, 6) else 'mp.') if not soft else ('mp>.' if i in (0, 3, 6) else 'p.')))
            out.append(' '.join(toks))
        return out

    def taiko_bars(bs, light=False):
        out = []
        for b in bs:
            r = o.midi_pitch(b)
            r = r + 12 if r < 38 else r
            nm = o.pitch_name(r)
            out.append('%s:3:%s %s:3:mp %s:2:mp' % (nm, 'mf>' if light else 'f>', nm, nm))
        return out

    def bdrum(n, light=False):
        return ['k36:3:%s k41:3:mp k36:1:mp k41:1:p' % ('mp' if light else 'mf')] * n

    def timp_roll(vel_shape=True):
        return 'D2:1:pp D2:1:p D2:1:p D2:1:mp D2:1:mp D2:1:mf D2:1:f D2:1:ff'

    def pad(sec, tab, inst='strings2', vel=44):
        bs, vs = split(tab)
        sec.add('pad' if inst == 'strings2' else 'pad_' + inst, o.pad_bars(vs, 8), inst=inst, vel=vel, tie=True, swell=True)

    # ---- intro: a drone, a heartbeat, a roll
    s = S.section('intro', 4)
    bsI, vsI = split(INTRO)
    s.add('trombone', ['D2:8', 'D2:8', 'Bb1:8', 'C2:8'], vel=48, tie=True, swell=True)
    s.add('taiko', ['D2:8:mp', 'D2:8:mp', 'D2:4:mf r:4', 'D2:3:mf D2:3:mf D2:2:f'], vel=60)
    s.add('timp', ['r:8', 'r:8', 'r:8', timp_roll()], vel=60)
    pad(s, INTRO, vel=34)

    # ---- A: the horn and the trombone state the tune over the ostinato
    HA = ["D4:3 D4:1 F4:2 A4:2", "G4:3 F4:1 E4:2 D4:2", "D4:3 F4:1 Bb4:4", "C5:3 Bb4:1 A4:2 G4:2",
          "D5:4 C5:2 A4:2", "Bb4:3 A4:1 F4:4", "G4:2 Bb4:2 Eb5:4", "E5:3 D5:1 E5:4"]
    s = S.section('A', 8)
    bs, vs = split(A)
    s.add('ostinato', ostinato(bs), inst='strings', vel=70)
    s.add('taiko', taiko_bars(bs), vel=72)
    s.add('bdrum', bdrum(8), inst='perc', vel=66)
    s.add('horn', HA, vel=78, swell=True)
    s.add('trombone', o.shift(HA, -12), vel=70, swell=True)
    s.add('bass', o.bass_bars(bs, size=8), inst='bass', vel=62, tie=True)

    # ---- A again: the strings carry it, the trombone low, the brass answers on the long notes
    s = S.section('A2', 8)
    s.add('ostinato', ostinato(bs), inst='strings', vel=74)
    s.add('taiko', taiko_bars(bs), vel=76)
    s.add('bdrum', bdrum(8), inst='perc', vel=70)
    s.add('strings_m', HA, inst='strings', vel=80, swell=True)
    s.add('trombone', o.shift(HA, -12), vel=74, swell=True)
    s.add('brass', ['r:8', 'A4:8', 'r:8', 'r:8', 'r:8', 'D5:8', 'r:8', 'E5:8'], vel=62, swell=True)
    s.add('bass', o.bass_bars(bs, size=8), inst='bass', vel=66, tie=True)

    # ---- chorus: the trumpet and the horn lift it, the choir holds the notes
    MB = ["F5:4 D5:2 Bb4:2", "G5:4 E5:2 C5:2", "A5:3 F5:1 D5:4", "D5:6 A4:2",
          "D5:2 F5:2 Bb5:4", "C6:3 Bb5:1 G5:4", "Bb5:4 G5:2 Eb5:2", "E5:4 A4:2 E5:2"]
    bsB, vsB = split(B)
    s = S.section('chorus', 8)
    s.add('ostinato', ostinato(bsB), inst='strings', vel=74)
    s.add('taiko', taiko_bars(bsB), vel=82)
    s.add('bdrum', bdrum(8), inst='perc', vel=76)
    s.add('trumpet', MB, vel=84, swell=True)
    s.add('horn', o.shift(MB, -12), vel=76, swell=True)
    s.add('choir', o.pad_bars(vsB, 8), inst='choir', vel=62, tie=True, swell=True)
    s.add('bass', o.bass_bars(bsB, size=8), inst='bass', vel=72, tie=True)

    # ---- break: the choir and tremolo strings over a heartbeat
    KC = ["A4:6 F4:2", "G4:4 Bb4:4", "F4:4 D5:4", "E5:8", "D5:6 A4:2", "D5:4 Bb4:4", "G4:4 Bb4:2 Eb5:2", "E5:8"]
    bsK, vsK = split(K)
    s = S.section('break', 8)
    pad(s, K, inst='trem', vel=42)
    s.add('choir', KC, vel=62, swell=True)
    s.add('taiko', ['D2:8:mp', 'r:8', 'D2:8:mp', 'r:8', 'D2:8:mp', 'r:8', 'D2:4:mp D2:4:mf', 'D2:2:mf D2:2:mf D2:2:f D2:2:f'], vel=64)
    s.add('bass', o.bass_bars(bsK, size=8), inst='bass', vel=50, tie=True)
    s.add('timp', ['r:8'] * 7 + [timp_roll()], vel=60)

    # ---- the last chorus: everything
    s = S.section('chorus2', 8)
    s.add('ostinato', ostinato(bsB), inst='strings', vel=80)
    s.add('taiko', taiko_bars(bsB), vel=90)
    s.add('bdrum', bdrum(8), inst='perc', vel=84)
    s.add('trumpet', MB, vel=92, swell=True)
    s.add('horn', o.shift(MB, -12), vel=84, swell=True)
    s.add('strings_m', MB, inst='strings', vel=78, swell=True)
    s.add('trombone', o.shift(MB, -24), vel=80, swell=True)
    s.add('choir', o.pad_bars(vsB, 8), inst='choir', vel=70, tie=True, swell=True)
    s.add('bass', o.bass_bars(bsB, size=8), inst='bass', vel=80, tie=True)
    s.add('crash', ['k49:8:f'] + ['r:8'] * 7, inst='perc', vel=84)

    # ---- outro
    s = S.section('outro', 4)
    s.add('taiko', ['D2:3:f> D2:3:mf D2:2:mf', 'D2:4:mf r:4', 'D2:8:mp', 'D2:8:f>'], vel=76)
    s.add('trombone', ['D2:8', 'D2:8', 'D2:8', 'D2:8'], vel=62, tie=True, swell=True)
    s.add('choir', o.pad_bars([v for b, v in OUT], 8), inst='choir', vel=56, tie=True, swell=True)
    s.add('crash', ['r:8', 'r:8', 'r:8', 'k49:8:mf'], inst='perc', vel=64)
    return S
