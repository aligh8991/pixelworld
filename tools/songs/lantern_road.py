"""
Lantern Road (day, peace): D Dorian, 6/8, walking tempo.

A traveller's theme in the way of Skyrim's daytime music: a harp figure and a long pedal in the low strings under a flute tune; the tune passes to a solo violin with a horn answering below;
the chorus lifts the tune to the string section with the horn beneath it (the progression F C Dm Am, the "bright" side of Dorian); a bridge turns darker (Bb F C Dm, the Aeolian colour)
for a solo cello over trembling strings and a choir; the last chorus brings everything, the timpani and a flute, then the harp and the flute close it as it began.

Harmony: every bar's chord is written out as a bass note and a voicing that moves by the smallest steps from the bar before (shown in the tables below).
"""
import orchestra as o


def build():
    S = o.Song('lantern_road', bpm=99, bar=6, lufs=-17.0, hall=(2.6, 1.3, 1.0), seed=51)

    # (bass, voicing) of every bar
    INTRO = [('D2', 'A3 D4 F4'), ('D2', 'A3 D4 F4'), ('C2', 'G3 C4 E4'), ('G2', 'B3 D4 G4')]
    A = [('D2', 'A3 D4 F4'), ('C2', 'A3 D4 F4'), ('B1', 'B3 D4 G4'), ('C2', 'C4 E4 G4'), ('D2', 'D4 F4 A4'), ('F2', 'C4 F4 A4'), ('G2', 'D4 G4 B4'), ('D2', 'D4 F4 A4')]
    B = [('F2', 'C4 F4 A4'), ('C2', 'C4 E4 G4'), ('D2', 'D4 F4 A4'), ('A1', 'C4 E4 A4'), ('F2', 'C4 F4 A4'), ('G2', 'B3 D4 G4'), ('C2', 'C4 E4 G4'), ('D2', 'D4 F4 A4')]
    BR = [('Bb1', 'D4 F4 Bb4'), ('F2', 'C4 F4 A4'), ('C2', 'C4 E4 G4'), ('D2', 'D4 F4 A4'), ('Bb1', 'D4 F4 Bb4'), ('F2', 'C4 F4 A4'), ('G2', 'B3 D4 G4'), ('G2', 'C4 D4 G4')]
    OUT = [('D2', 'A3 D4 F4'), ('C2', 'G3 C4 E4'), ('G2', 'B3 D4 G4'), ('D2', 'A3 D4 F4')]

    def parts(tab):
        return [b for b, v in tab], [v for b, v in tab]

    def common(sec, tab, pad_inst='strings2', pad_vel=45, harp_vel=58, bass_vel=56, cello_b=False, harp=True, harp_bars=None):
        bs, vs = parts(tab)
        sec.add('pad' if pad_inst == 'strings2' else 'pad_' + pad_inst, o.pad_bars(vs), inst=pad_inst, vel=pad_vel, tie=True, swell=True)
        sec.add('bass', o.bass_bars(bs), inst='bass', vel=bass_vel, tie=True)
        if cello_b:
            sec.add('cello_b', o.bass_bars(bs, octave=12), inst='cello', role='bass', vel=bass_vel - 4, tie=True, swell=True)
        if harp:
            hb = o.arp_bars(bs, vs)
            if harp_bars:
                hb = [h if i in harp_bars else 'r:6' for i, h in enumerate(hb)]
            sec.add('harp', hb, vel=harp_vel)

    # ---- intro: the harp alone under a low pedal, the flute lifts the first notes
    s = S.section('intro', 4)
    common(s, INTRO, pad_vel=36, harp_vel=52, bass_vel=44)
    s.add('cello_p', ['D3:6', 'D3:6', 'C3:6', 'G2:6'], inst='cello', role='bass', vel=48, tie=False, swell=True)
    s.add('flute', ['r:6', 'r:6', 'D5:3 C5:3', 'B4:6'], vel=62, swell=True)

    # ---- A: the tune on the flute
    FA = ["A4:3 F4:1 G4:1 A4:1", "D5:4 C5:1 A4:1", "B4:3 D5:1 B4:1 G4:1", "C5:2 E5:2 D5:1 C5:1", "F5:3 E5:1 D5:1 A4:1", "C5:1 F5:2 A5:3", "G5:2 F5:1 E5:1 D5:2", "D5:4 A4:2"]
    s = S.section('A', 8)
    common(s, A, pad_vel=44, harp_vel=58, bass_vel=54)
    s.add('flute', FA, vel=72, swell=True)

    # ---- A again: a solo violin takes the tune, a horn answers beneath it
    VA = ["A4:2 C5:1 D5:3", "F5:3 E5:1 D5:1 C5:1", "B4:2 D5:1 G5:3", "E5:3 D5:1 C5:2", "F5:2 A5:1 G5:1 F5:1 E5:1", "A5:3 F5:1 C5:2", "B4:2 D5:1 G5:3", "F5:3 D5:3"]
    HA = ["D4:6", "C4:3 D4:3", "B3:6", "C4:3 E4:3", "D4:6", "C4:3 F4:3", "D4:6", "A3:3 D4:3"]
    s = S.section('A2', 8)
    common(s, A, pad_vel=48, harp_vel=60, bass_vel=58, cello_b=True)
    s.add('violin', VA, vel=78, swell=True)
    s.add('horn', HA, vel=62, swell=True)

    # ---- chorus: the strings sing the tune, the horn doubles it an octave below
    MB = ["C5:3 F5:2 A5:1", "G5:3 E5:2 C5:1", "D5:3 F5:2 A5:1", "E5:4 C5:1 A4:1", "C5:2 F5:1 A5:3", "G5:3 D5:2 B4:1", "E5:2 G5:2 C6:2", "A5:3 F5:1 D5:2"]
    s = S.section('chorus', 8)
    common(s, B, pad_vel=54, harp_vel=60, bass_vel=66, cello_b=True)
    s.add('strings', MB, vel=88, swell=True)
    s.add('horn', o.shift(MB, -12), vel=70, swell=True)
    s.add('timp', ['D3:3:mf> A2:3'] + ['D3:3 A2:3'] * 7, vel=58)

    # ---- bridge: darker, nearly still: a cello over trembling strings and a choir
    CB = ["D5:3 C5:2 Bb4:1", "A4:3 C5:3", "E5:4 D5:1 C5:1", "D5:3 A4:3", "Bb4:2 D5:2 F5:2", "A4:2 C5:2 F5:2", "G5:3 D5:3", "D5:3 C5:3"]
    s = S.section('bridge', 8)
    common(s, BR, pad_inst='trem', pad_vel=40, harp_vel=52, bass_vel=48, harp_bars=(0, 2, 4, 6))
    s.add('oohs', o.pad_bars([v for b, v in BR]), inst='oohs', vel=46, tie=True, swell=True)
    s.add('cello', CB, vel=72, swell=True)

    # ---- last chorus: everything, with a flute on the tune and the timpani
    s = S.section('chorus2', 8)
    common(s, B, pad_vel=62, harp_vel=58, bass_vel=76, cello_b=True)
    s.add('strings', MB, vel=98, swell=True)
    s.add('horn', o.shift(MB, -12), vel=82, swell=True)
    s.add('flute', MB, vel=80, swell=True)
    s.add('oohs', o.pad_bars([v for b, v in B]), inst='oohs', vel=60, tie=True, swell=True)
    s.add('timp', ['D3:3:f> A2:3'] + ['D3:3:mf A2:3'] * 7, vel=80)
    s.add('perc', ['k49:6:mf'] + ['r:6'] * 7, vel=74)

    # ---- outro: as it began
    s = S.section('outro', 4)
    common(s, OUT, pad_vel=34, harp_vel=48, bass_vel=44)
    s.add('cello_p', ['D3:6', 'C3:6', 'G2:6', 'D3:6'], inst='cello', role='bass', vel=44, swell=True)
    s.add('flute', ["A4:3 F4:1 G4:2", "E4:6", "D5:3 B4:3", "D4:6"], vel=58, swell=True)
    return S
