"""
The five pieces of pixelworld, written from scratch for tools/make_music.py (the studio: instruments, voice leading, mix, master).

Each piece has a verse (a quiet tune), a chorus (the hook, higher and fuller), a bridge (static, as in Skyrim) and a final chorus lifted by more voices.
Every chord is a diatonic chord of the mode (so the harmony stays inside it), the chord changes follow the modal formulas (Dorian i-IV, Mixolydian I-bVII, Phrygian i-bII, Lydian I-II),
and the tune lands on chord tones on the strong beats. Only a few layers play at once: the tune, a held pad, a bass, a guitar and some percussion.

  lantern_road      D Dorian, 6/8      a road in daylight: a walking verse, a rising chorus, a still bridge for horn and strings
  harvest_fair      G Mixolydian, 6/8  a dance: a skipping verse, a sing-along chorus, a break for flute and guitar
  moonlit_cloister  E Phrygian, 3/4    a chant: voices over drones and bells; the chorus rises to A and falls back to E by the semitone F-E
  iron_banners      D Phrygian, 6/8   a march: a horn tune over low strings and taiko, a lament for men's voices, a final chorus with everything
  hearth_and_rain   F Lydian, 3/4      a lullaby: the raised fourth (B natural) over F and G gives its warmth

Run:  python tools/pieces.py [out_folder] [piece names] [--debug]      (default folder: public/music)
"""
import os, sys
import make_music as mm

Sec = mm.Sec

# ------------------------------------------------------------------ Lantern Road (D Dorian, 6/8)
LV = [('Dm', [(69, 3), (65, 1), (64, 1), (62, 1)]), ('C', [(64, 3), (67, 3)]), ('G', [(71, 3), (67, 1), (69, 1), (67, 1)]), ('Dm', [(65, 2), (69, 1), (74, 3)]),
      ('F', [(72, 3), (69, 1), (67, 1), (65, 1)]), ('C', [(64, 2), (67, 1), (72, 3)]), ('G', [(71, 2), (69, 1), (67, 3)]), ('Dm', [(69, 3), (62, 3)])]
LC = [('F', [(72, 3), (77, 3)]), ('C', [(76, 3), (72, 3)]), ('Dm', [(74, 2), (77, 1), (81, 3)]), ('Am', [(76, 3), (72, 1), (69, 2)]),
      ('F', [(77, 3), (72, 1), (69, 1), (72, 1)]), ('C', [(76, 3), (79, 3)]), ('G', [(74, 2), (71, 1), (67, 3)]), ('Dm', [(69, 6)])]
LB = [('Am', [(72, 6)]), ('Am', [(76, 3), (72, 3)]), ('F', [(77, 6)]), ('F', [(72, 3), (69, 3)]),
      ('C', [(67, 6)]), ('C', [(64, 3), (67, 3)]), ('G', [(71, 6)]), ('G', [(74, 3), (71, 3)])]
LI = [('Dm', []), ('Dm', []), ('C', [(64, 3), (67, 3)]), ('G', [(71, 6)])]
LO = [('Dm', [(69, 3), (65, 3)]), ('C', [(64, 3), (67, 3)]), ('G', [(71, 3), (67, 3)]), ('Dm', [(62, 6)])]

LANTERN = dict(name='lantern_road', seed=4101, E0=0.27, pcs=[0, 2, 4, 5, 7, 9, 11], tonic=38, lufs=-17.0, rubato=0.012, lean=1.04, hall=(2.4, 1.3, 1.0), bus={},
    form=[
        Sec('intro', LI, mel=('flute',), gtr='pick63', gtrv=0.6, drone=0.5, dyn=(0.55, 0.65)),
        Sec('verse', LV, mel=('flute',), gtr='pick63', gtrv=0.6, bass='cello', bassv=0.45, drone=0.35, dyn=(0.72, 0.80)),
        Sec('chorus', LC, mel=('violin',), pad='str', padv=0.45, bass='cello', bassv=0.6, gtr='pick63', gtrv=0.55, perc='lantern', percv=0.5, dyn=(0.84, 0.90)),
        Sec('verse', LV, mel=('flute',), mel_b=('violin',), pad='str', padv=0.3, bass='cello', bassv=0.5, gtr='pick63', gtrv=0.55, drone=0.3, dyn=(0.76, 0.82)),
        Sec('chorus', LC, mel=('violin',), pad='str', padv=0.5, bass='cello', bassv=0.65, gtr='pick63', gtrv=0.5, perc='lantern', percv=0.55, dyn=(0.88, 0.94)),
        Sec('bridge', LB, mel=('horn',), pad='strchoir', padv=0.45, bass='cello', bassv=0.5, drone=0.5, call=True, dyn=(0.62, 0.90)),
        Sec('chorus', LC, mel=('violin',), pad='str', padv=0.55, bass='cello', bassv=0.7, gtr='pick63', gtrv=0.5, perc='lantern', percv=0.5, call=True, dyn=(0.92, 1.0)),
        Sec('outro', LO, mel=('flute',), pad='str', padv=0.25, gtr='pick63', gtrv=0.5, drone=0.3, dyn=(0.55, 0.40)),
    ])

# ------------------------------------------------------------------ Harvest Fair (G Mixolydian, 6/8)
HV = [('G', [(67, 1), (71, 1), (74, 1), (71, 1), (67, 1), (71, 1)]), ('F', [(69, 1), (72, 1), (77, 1), (72, 1), (69, 1), (72, 1)]), ('G', [(74, 2), (71, 1), (67, 3)]), ('C', [(72, 2), (67, 1), (64, 3)]),
      ('G', [(67, 1), (71, 1), (74, 1), (79, 3)]), ('F', [(77, 2), (76, 1), (72, 1), (74, 1), (72, 1)]), ('C', [(72, 1), (76, 1), (79, 1), (76, 3)]), ('G', [(71, 3), (67, 3)])]
HC = [('C', [(76, 3), (76, 1), (74, 1), (72, 1)]), ('G', [(71, 3), (71, 1), (69, 1), (67, 1)]), ('F', [(72, 3), (77, 3)]), ('G', [(74, 2), (74, 2), (71, 2)]),
      ('C', [(76, 3), (79, 3)]), ('G', [(79, 2), (74, 2), (71, 2)]), ('F', [(77, 2), (72, 2), (69, 2)]), ('G', [(74, 3), (67, 3)])]
HB = [('Am', [(72, 3), (69, 3)]), ('Dm', [(74, 3), (69, 3)]), ('F', [(72, 3), (65, 3)]), ('C', [(64, 3), (67, 3)]),
      ('Am', [(72, 3), (76, 3)]), ('Dm', [(77, 3), (74, 3)]), ('F', [(72, 3), (69, 3)]), ('G', [(71, 3), (67, 3)])]
HI = [('G', []), ('G', [(67, 3), (74, 3)])]
HO = [('G', [(74, 3), (71, 3)]), ('G', [(67, 6)])]

HARVEST = dict(name='harvest_fair', seed=4102, E0=0.19, pcs=[0, 2, 4, 5, 7, 9, 11], tonic=43, lufs=-16.5, rubato=0.006, lean=1.02, hall=(1.8, 1.0, 0.8), bus={},
    form=[
        Sec('intro', HI, mel=('flute',), gtr='strum', gtrv=0.45, perc='fair', percv=0.4, dyn=(0.7, 0.8)),
        Sec('verse', HV, mel=('violin',), gtr='strum', gtrv=0.5, perc='fair', percv=0.5, dyn=(0.80, 0.86)),
        Sec('verse', HV, mel=('violin',), mel_b=('flute',), gtr='strum', gtrv=0.5, bass='pluck', bassv=0.5, perc='fair', percv=0.6, tamb=True, dyn=(0.84, 0.90)),
        Sec('chorus', HC, mel=('violin',), pad='str', padv=0.35, bass='cello', bassv=0.55, gtr='strum', gtrv=0.55, perc='fair', percv=0.7, tamb=True, dyn=(0.90, 0.95)),
        Sec('bridge', HB, mel=('flute',), gtr='pick63', gtrv=0.5, bass='pluck', bassv=0.4, drone=0.3, perc='fair', percv=0.4, dyn=(0.75, 0.85)),
        Sec('verse', HV, mel=('flute',), mel_b=('violin',), pad='str', padv=0.3, gtr='strum', gtrv=0.5, bass='pluck', bassv=0.5, perc='fair', percv=0.6, tamb=True, dyn=(0.84, 0.90)),
        Sec('chorus', HC, mel=('violin',), pad='str', padv=0.4, bass='cello', bassv=0.6, gtr='strum', gtrv=0.55, perc='fair', percv=0.75, dyn=(0.92, 0.97)),
        Sec('verse', HV, mel=('violin',), mel_b=('flute',), gtr='strum', gtrv=0.5, bass='pluck', bassv=0.5, perc='fair', percv=0.5, dyn=(0.80, 0.86)),
        Sec('chorus', HC, mel=('violin',), pad='str', padv=0.4, bass='cello', bassv=0.6, gtr='strum', gtrv=0.55, perc='fair', percv=0.75, tamb=True, dyn=(0.92, 0.97)),
        Sec('chorus', HC, mel=('violin',), pad='str', padv=0.5, bass='cello', bassv=0.65, gtr='strum', gtrv=0.55, perc='fair', percv=0.8, tamb=True, dyn=(0.95, 1.0)),
        Sec('outro', HO, mel=('violin',), gtr='strum', gtrv=0.4, perc='fair', percv=0.3, dyn=(0.75, 0.5)),
    ])

# ------------------------------------------------------------------ Moonlit Cloister (E Phrygian, 3/4)
MV = [('Em', [(71, 6)]), ('Em', [(67, 3), (64, 3)]), ('F', [(65, 3), (69, 3)]), ('Em', [(71, 3), (67, 3)]),
      ('Am', [(72, 3), (69, 3)]), ('G', [(67, 3), (71, 3)]), ('F', [(69, 3), (65, 3)]), ('Em', [(64, 6)])]
MC = [('Am', [(76, 3), (72, 3)]), ('F', [(77, 3), (72, 3)]), ('Em', [(76, 3), (71, 3)]), ('Em', [(71, 3), (76, 3)]),
      ('Am', [(76, 3), (81, 3)]), ('G', [(79, 3), (74, 3)]), ('F', [(72, 3), (69, 3)]), ('Em', [(71, 3), (64, 3)])]
MB = [('Em', [(76, 6)]), ('Em', [(79, 3), (76, 3)]), ('Dm', [(77, 6)]), ('Dm', [(74, 3), (69, 3)]),
      ('C', [(72, 6)]), ('C', [(76, 3), (72, 3)]), ('F', [(77, 3), (72, 3)]), ('Em', [(71, 3), (64, 3)])]
MI = [('Em', []), ('Em', [(76, 6)])]
MO = [('Em', [(67, 3), (64, 3)]), ('Em', [])]

CLOISTER = dict(name='moonlit_cloister', seed=4103, E0=0.38, pcs=[0, 2, 4, 5, 7, 9, 11], tonic=40, lufs=-19.0, rubato=0.02, lean=1.05, hall=(3.4, 1.8, 1.2), bus={'drone': 0.5},
    form=[
        Sec('intro', MI, mel=('bell',), drone=0.5, bells=0.6, dyn=(0.45, 0.55)),
        Sec('verse', MV, mel=('choir',), gtr='sparse', gtrv=0.45, drone=0.5, bells=0.4, dyn=(0.60, 0.68)),
        Sec('chorus', MC, mel=('violin',), pad='str', padv=0.45, bass='cello', bassv=0.5, gtr='sparse', gtrv=0.4, drone=0.4, bells=0.6, dyn=(0.72, 0.80)),
        Sec('verse', MV, mel=('flute',), pad='choir', padv=0.35, bass='cello', bassv=0.4, gtr='sparse', gtrv=0.4, drone=0.4, bells=0.4, dyn=(0.66, 0.74)),
        Sec('chorus', MC, mel=('choir',), mel_b=('violin',), pad='strchoir', padv=0.5, bass='cello', bassv=0.55, gtr='sparse', gtrv=0.35, drone=0.4, bells=0.8, call=True, dyn=(0.76, 0.84)),
        Sec('bridge', MB, mel=('flute',), mel_b=('violin',), pad='str', padv=0.35, drone=0.5, bells=0.5, dyn=(0.62, 0.78)),
        Sec('chorus', MC, mel=('choir',), pad='strchoir', padv=0.55, bass='cello', bassv=0.6, drone=0.4, bells=0.9, call=True, perc='soft', percv=0.3, dyn=(0.80, 0.88)),
        Sec('outro', MO, mel=('bell',), drone=0.4, bells=0.6, dyn=(0.55, 0.35)),
    ])

# ------------------------------------------------------------------ Iron Banners (D Phrygian, 6/8)
IV = [('Dm', [(62, 3), (65, 1), (67, 1), (69, 1)]), ('Dm', [(69, 3), (65, 3)]), ('Eb', [(70, 3), (67, 3)]), ('Dm', [(69, 2), (65, 1), (62, 3)]),
      ('Gm', [(67, 3), (70, 1), (74, 1), (72, 1)]), ('Cm', [(72, 3), (67, 3)]), ('Bb', [(70, 3), (65, 3)]), ('Cm', [(67, 3), (63, 3)])]
IC = [('Dm', [(74, 3), (77, 3)]), ('Bb', [(77, 2), (74, 1), (70, 3)]), ('Cm', [(72, 3), (75, 3)]), ('Dm', [(77, 3), (81, 3)]),
      ('Dm', [(81, 3), (77, 3)]), ('Bb', [(77, 2), (74, 1), (70, 3)]), ('Eb', [(79, 3), (75, 3)]), ('Dm', [(74, 6)])]
IL = [('Dm', [(69, 6)]), ('Gm', [(70, 3), (67, 3)]), ('Dm', [(74, 6)]), ('Cm', [(72, 3), (67, 3)]),
      ('Gm', [(70, 6)]), ('Eb', [(75, 3), (70, 3)]), ('Cm', [(72, 6)]), ('Dm', [(69, 3), (62, 3)])]
II = [('Dm', []), ('Dm', []), ('Dm', [(62, 3), (69, 3)]), ('Eb', [(70, 3), (67, 3)])]
IO = [('Dm', [(62, 3), (69, 3)]), ('Dm', [(62, 6)])]

BANNERS = dict(name='iron_banners', seed=4104, E0=0.22, pcs=[0, 2, 3, 5, 7, 9, 10], tonic=38, lufs=-16.0, rubato=0.004, lean=1.0, hall=(2.2, 1.2, 0.9), bus={'perc': 0.7},
    form=[
        Sec('intro', II, mel=('horn',), call=True, gtr='march', gtrv=0.5, drone=0.5, perc='march', percv=0.5, tai=0.8, dyn=(0.55, 0.8)),
        Sec('verse', IV, mel=('horn',), gtr='march', gtrv=0.55, bass='cello', bassv=0.55, drone=0.3, perc='march', percv=0.6, tai=0.9, dyn=(0.82, 0.88)),
        Sec('chorus', IC, mel=('horn',), mel_b=('horn', 'violin8'), pad='str', padv=0.5, bass='cello', bassv=0.7, gtr='march', gtrv=0.5, perc='march', percv=0.8, tai=1.0, dyn=(0.90, 1.0)),
        Sec('verse', IV, mel=('horn',), mel_b=('violin',), pad='str', padv=0.4, bass='cello', bassv=0.6, gtr='march', gtrv=0.55, drone=0.3, perc='march', percv=0.7, tai=0.95, dyn=(0.86, 0.92)),
        Sec('chorus', IC, mel=('horn', 'violin8'), pad='strchoir', padv=0.55, bass='cello', bassv=0.7, gtr='march', gtrv=0.5, perc='march', percv=0.85, tai=1.0, dyn=(0.92, 1.0)),
        Sec('lament', IL, mel=('horn',), pad='choir', padv=0.5, bass='cello', bassv=0.5, drone=0.5, perc='soft', percv=0.3, tai=0.5, call=True, dyn=(0.60, 0.85)),
        Sec('verse', IV, mel=('horn',), mel_b=('horn', 'violin'), pad='str', padv=0.45, bass='cello', bassv=0.65, gtr='march', gtrv=0.55, perc='march', percv=0.8, tai=1.0, dyn=(0.90, 0.95)),
        Sec('chorus', IC, mel=('horn', 'violin8'), pad='strchoir', padv=0.6, bass='cello', bassv=0.75, gtr='march', gtrv=0.45, perc='march', percv=0.9, tai=1.0, call=True, dyn=(0.95, 1.0)),
        Sec('outro', IO, mel=('horn',), pad='str', padv=0.3, bass='cello', bassv=0.5, drone=0.4, perc='march', percv=0.5, tai=0.8, dyn=(0.8, 0.5)),
    ])

# ------------------------------------------------------------------ Hearth and Rain (F Lydian, 3/4)
RV = [('F', [(69, 3), (72, 3)]), ('F', [(77, 3), (72, 3)]), ('G', [(74, 3), (71, 3)]), ('F', [(72, 3), (69, 3)]),
      ('Dm', [(74, 3), (77, 3)]), ('C', [(76, 3), (72, 3)]), ('G', [(71, 3), (67, 3)]), ('F', [(69, 6)])]
RC = [('F', [(72, 3), (77, 3)]), ('G', [(74, 3), (79, 3)]), ('Am', [(81, 3), (76, 3)]), ('G', [(79, 3), (74, 3)]),
      ('F', [(77, 3), (81, 3)]), ('G', [(79, 3), (83, 3)]), ('C', [(84, 3), (79, 3)]), ('F', [(77, 6)])]
RB = [('Dm', [(77, 6)]), ('Am', [(76, 3), (72, 3)]), ('F', [(77, 3), (72, 3)]), ('C', [(79, 3), (76, 3)]),
      ('Dm', [(74, 3), (69, 3)]), ('Am', [(72, 3), (76, 3)]), ('G', [(74, 3), (71, 3)]), ('F', [(72, 6)])]
RI = [('F', []), ('F', [(72, 3), (69, 3)])]
RO = [('F', [(72, 3), (65, 3)]), ('F', [])]

HEARTH = dict(name='hearth_and_rain', seed=4105, E0=0.36, pcs=[0, 2, 4, 5, 7, 9, 11], tonic=41, lufs=-18.0, rubato=0.015, lean=1.045, hall=(2.6, 1.4, 1.0), bus={},
    form=[
        Sec('intro', RI, mel=('bell',), gtr='pick34', gtrv=0.5, bells=0.5, dyn=(0.5, 0.6)),
        Sec('verse', RV, mel=('flute',), gtr='pick34', gtrv=0.5, bass='cello', bassv=0.35, dyn=(0.70, 0.75)),
        Sec('chorus', RC, mel=('violin',), pad='str', padv=0.4, bass='cello', bassv=0.5, gtr='pick34', gtrv=0.5, perc='heart', percv=0.4, dyn=(0.80, 0.86)),
        Sec('verse', RV, mel=('flute',), mel_b=('violin',), pad='str', padv=0.3, bass='cello', bassv=0.4, gtr='pick34', gtrv=0.5, dyn=(0.74, 0.80)),
        Sec('chorus', RC, mel=('violin',), pad='str', padv=0.5, bass='cello', bassv=0.55, gtr='pick34', gtrv=0.5, perc='heart', percv=0.5, bells=0.5, dyn=(0.84, 0.90)),
        Sec('bridge', RB, mel=('flute',), pad='choir', padv=0.3, drone=0.4, gtr='pick34', gtrv=0.4, dyn=(0.62, 0.78)),
        Sec('chorus', RC, mel=('violin', 'flute8'), pad='strchoir', padv=0.5, bass='cello', bassv=0.6, gtr='pick34', gtrv=0.5, perc='heart', percv=0.5, bells=0.7, call=True, dyn=(0.88, 0.95)),
        Sec('outro', RO, mel=('bell',), gtr='pick34', gtrv=0.4, bells=0.5, dyn=(0.5, 0.35)),
    ])

PIECES = [LANTERN, HARVEST, CLOISTER, BANNERS, HEARTH]

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--debug']
    out = os.path.join('public', 'music') if len(args) < 1 else args[0]
    want = args[1:]
    for piece in PIECES:
        if not want or piece['name'] in want:
            mm.render(piece, out, debug='--debug' in sys.argv)
