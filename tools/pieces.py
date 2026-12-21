"""
The five pieces of pixelworld, with new melodies (this file) played by the instruments and the mix of make_music.py.

The brief for this version: new tunes, written from nothing; open and uncrowded (one player carries the tune, a second at most answers it, and whole bars are left to the drone);
the scales chosen for the mood (Dorian for a road, Mixolydian for a dance, Phrygian for the night and for war, Lydian for a warm room); horn calls, strings and a choir as in Skyrim;
simple folk harmony as in Stronghold. Every tune is built from a short motif that is repeated, varied and sent up and down the chord, and phrases that answer each other (4 + 4 bars).

  lantern_road      D Dorian, 6/8   a walking tune: up a minor triad, down by step; the second part climbs to A and rests on slow notes
  harvest_fair      G Mixolydian, fast 6/8   a skipping dance (G-B-D-B), a second tune that plays two against three
  moonlit_cloister  E Phrygian, 3/4   a chant: it sits on E, rises by step and falls back by the semitone F-E
  iron_banners      D Phrygian, 6/8   a march: a rising line, the minor sixth (Bb) as the dark colour, a lament in long horn notes
  hearth_and_rain   F Lydian, 3/4   a lullaby: the raised fourth (B natural) in the second bar of the tune gives it its warmth

Run:  python tools/pieces.py [out_folder] [piece names]     (default folder: public/music)
"""
import os, sys
import make_music as mm

S = mm.S

# ------------------------------------------------------------------ Lantern Road (D Dorian, 6/8)
LA = [('Dm', [(62, 2), (65, 1), (69, 3)]), ('Dm', [(67, 2), (65, 1), (64, 3)]), ('C', [(64, 2), (67, 1), (72, 3)]), ('Am', [(71, 2), (69, 1), (67, 3)]),
      ('F', [(65, 2), (69, 1), (72, 3)]), ('C', [(71, 1), (69, 1), (67, 1), (64, 3)]), ('G', [(62, 2), (67, 1), (71, 3)]), ('Dm', [(69, 3), (62, 3)])]
LA2 = [('Dm', [(62, 1), (65, 1), (69, 1), (74, 3)]), ('Dm', [(72, 2), (69, 1), (67, 3)]), ('C', [(64, 1), (67, 1), (72, 1), (76, 3)]), ('Am', [(74, 2), (72, 1), (71, 3)]),
       ('F', [(72, 2), (69, 1), (65, 3)]), ('C', [(67, 1), (69, 1), (71, 1), (72, 3)]), ('G', [(74, 3), (71, 3)]), ('Dm', [(69, 6)])]
LB = [('F', [(72, 3), (77, 3)]), ('C', [(76, 2), (74, 1), (72, 3)]), ('Dm', [(74, 3), (77, 3)]), ('Am', [(76, 3), (72, 1), (69, 2)]),
      ('F', [(77, 2), (79, 1), (81, 3)]), ('C', [(79, 3), (76, 3)]), ('G', [(74, 2), (71, 1), (67, 3)]), ('Dm', [(74, 3), (69, 3)])]
LBR = [('Dm', [(74, 6)]), ('Dm', [(72, 3), (69, 3)]), ('C', [(67, 6)]), ('C', [(64, 3), (67, 3)]),
       ('F', [(69, 6)]), ('F', [(72, 6)]), ('G', [(71, 6)]), ('G', [(74, 6)])]
LIN = [('Dm', []), ('Dm', [(62, 6)]), ('C', [(64, 3), (67, 3)]), ('Dm', [(69, 6)])]
LOUT = [('Dm', [(69, 3), (65, 3)]), ('C', [(64, 3), (67, 3)]), ('Dm', [(62, 6)]), ('Dm', [])]

LANTERN = dict(
    name='lantern_road', seed=3101, E0=0.27, CH=mm.LR_CH, pcs=[0, 2, 4, 5, 7, 9, 11], lufs=-16.0, perc='lantern', rubato=0.012, lean=1.045, reverb=(3.4, 1.7, 1.0), pad_oct=12, pad_gain=(0.30, 0.26), bus={},
    form=[
        S('intro', LIN, 'arp', (0.55, 0.65), lead=('gtr',), wash=0.2, drone=1),
        S('A1', LA, 'drone', (0.74, 0.80), lead=('gtr',), wash=0.2),
        S('A2', LA2, 'drone', (0.80, 0.86), lead=('flute',), wash=0.3, bass=0.3, drone=1),
        S('B1', LB, 'arp', (0.84, 0.90), lead=('violin',), wash=0.4, bass=0.4, drone=1, drums=0.35),
        S('bridge', LBR, 'sparse', (0.66, 0.92), lead=('violin',), wash=0.45, choir=0.5, call=1, drone=1),
        S('A3', LA2, 'drone', (0.92, 0.96), lead=('violin', 'gtr'), wash=0.5, bass=0.5, drone=1, drums=0.5, tamb=1),
        S('B2', LB, 'arp', (0.94, 0.90), lead=('flute', 'violin8'), wash=0.5, bass=0.5, drone=1, drums=0.5),
        S('A4', LA, 'drone', (0.72, 0.60), lead=('gtr',), wash=0.25, drone=1, drums=0.2),
        S('outro', LOUT, 'arp', (0.55, 0.40), lead=('gtr',), wash=0.2, drone=1),
    ])

# ------------------------------------------------------------------ Harvest Fair (G Mixolydian, fast 6/8)
HA = [('G', [(67, 1), (71, 1), (74, 1), (71, 1), (67, 1), (71, 1)]), ('G', [(74, 3), (76, 3)]), ('F', [(77, 2), (76, 1), (74, 1), (72, 1), (69, 1)]), ('F', [(72, 3), (69, 3)]),
      ('C', [(72, 1), (76, 1), (79, 1), (76, 3)]), ('Am', [(72, 2), (69, 1), (72, 3)]), ('Dm', [(74, 2), (72, 1), (69, 3)]), ('G', [(71, 3), (67, 3)])]
HB = [('G', [(79, 2), (79, 2), (74, 2)]), ('F', [(77, 2), (77, 2), (72, 2)]), ('C', [(76, 2), (79, 2), (76, 2)]), ('G', [(74, 2), (71, 2), (67, 2)]),
      ('Am', [(72, 2), (76, 2), (81, 2)]), ('F', [(77, 2), (76, 2), (72, 2)]), ('Dm', [(74, 2), (77, 2), (74, 2)]), ('G', [(71, 3), (67, 3)])]
HIN = [('G', []), ('G', [(67, 3), (74, 3)])]
HBRK = [('G', []), ('F', []), ('C', [(76, 2), (79, 2), (76, 2)]), ('G', [(74, 3), (67, 3)])]
HOUT = [('G', [(74, 3), (71, 3)]), ('G', [(67, 6)])]

HARVEST = dict(
    name='harvest_fair', seed=3102, E0=0.19, CH=mm.HF_CH, pcs=[0, 2, 4, 5, 7, 9, 11], lufs=-16.0, perc='fair', rubato=0.006, lean=1.02, reverb=(2.2, 1.2, 0.8), pad_oct=12, pad_gain=(0.26, 0.22), bus={'str': 0.8},
    form=[
        S('intro', HIN, 'strum', (0.7, 0.8), lead=('flute',), drums=0.4),
        S('A1', HA, 'strum', (0.82, 0.88), lead=('violin',), drums=0.6),
        S('A2', HA, 'strum', (0.88, 0.92), lead=('violin', 'flute8'), wash=0.2, drone=1, drums=0.8, tamb=1),
        S('B1', HB, 'strum', (0.90, 0.95), lead=('flute', 'harm'), wash=0.25, bass=0.3, drone=1, drums=0.9, tamb=1),
        S('A3', HA, 'strum', (0.95, 1.00), lead=('violin', 'gtr'), wash=0.3, bass=0.4, drone=1, drums=1.0, tamb=1),
        S('break', HBRK, 'drone', (0.8, 0.9), lead=('flute',), drone=1, drums=0.8),
        S('B2', HB, 'strum', (0.95, 1.00), lead=('violin', 'flute8'), wash=0.3, bass=0.4, drone=1, drums=1.0, tamb=1),
        S('B3', HB, 'strum', (0.95, 1.00), lead=('violin', 'flute'), wash=0.3, bass=0.4, drone=1, drums=1.0, tamb=1),
        S('A4', HA, 'strum', (0.95, 1.00), lead=('violin', 'gtr'), wash=0.3, bass=0.4, drone=1, drums=1.0, tamb=1),
        S('A5', HA, 'strum', (0.92, 0.80), lead=('violin',), wash=0.25, drone=1, drums=0.7, tamb=1),
        S('outro', HOUT, 'drone', (0.75, 0.5), lead=('violin', 'gtr'), drums=0.3),
    ])

# ------------------------------------------------------------------ Moonlit Cloister (E Phrygian, 3/4)
MA = [('Em', [(64, 6)]), ('Em', [(67, 3), (69, 3)]), ('F', [(69, 3), (65, 3)]), ('Em', [(64, 6)]),
      ('Em', [(67, 2), (69, 2), (71, 2)]), ('Dm', [(72, 3), (69, 3)]), ('F', [(69, 2), (67, 2), (65, 2)]), ('Em', [(64, 6)])]
MB = [('Am', [(72, 6)]), ('F', [(76, 3), (74, 3)]), ('Dm', [(72, 3), (69, 3)]), ('Em', [(71, 3), (67, 3)]),
      ('Am', [(72, 3), (76, 3)]), ('F', [(77, 3), (76, 3)]), ('Dm', [(74, 3), (72, 3)]), ('Em', [(71, 3), (64, 3)])]
MC = [('Em', [(76, 6)]), ('F', [(77, 3), (76, 3)]), ('Em', [(76, 6)]), ('Dm', [(74, 3), (72, 3)]),
      ('Am', [(72, 6)]), ('F', [(69, 3), (72, 3)]), ('Dm', [(74, 3), (72, 3)]), ('Em', [(71, 3), (64, 3)])]
MIN = [('Em', []), ('Em', [(64, 6)])]
MOUT = [('Em', [(67, 3), (64, 3)]), ('Em', [])]

CLOISTER = dict(
    name='moonlit_cloister', seed=3103, E0=0.42, CH=mm.MC_CH, pcs=[0, 2, 4, 5, 7, 9, 11], lufs=-18.5, perc='soft', rubato=0.02, lean=1.05, reverb=(5.2, 3.0, 1.5), pad_oct=12, pad_gain=(0.18, 0.14), bus={'choir': 1.25, 'bell': 1.5, 'wood': 1.2, 'str': 0.85},
    form=[
        S('intro', MIN, 'sparse', (0.45, 0.55), lead=('bell',), wash=0.2, drone=1, bells=0.8),
        S('A1', MA, 'sparse', (0.60, 0.68), lead=('choir',), wash=0.3, drone=1, bells=0.5),
        S('A2', MA, 'sparse', (0.66, 0.74), lead=('flute',), wash=0.4, bass=0.4, choir=0.3, drone=1, bells=0.5),
        S('B1', MB, 'sparse', (0.72, 0.80), lead=('violin',), wash=0.5, bass=0.5, call=1, drone=1, bells=0.7),
        S('C1', MC, 'sparse', (0.76, 0.84), lead=('choir',), wash=0.6, bass=0.6, drone=1, bells=0.9, call=1),
        S('A3', MA, 'sparse', (0.74, 0.66), lead=('choir', 'flute'), wash=0.4, bass=0.4, drone=1, bells=0.6),
        S('outro', MOUT, 'sparse', (0.55, 0.35), lead=('bell',), wash=0.2, drone=1, bells=0.8),
    ])

# ------------------------------------------------------------------ Iron Banners (D Phrygian, march in 6/8)
IA = [('Dm', [(62, 3), (65, 1), (67, 1), (69, 1)]), ('Dm', [(70, 3), (69, 3)]), ('Eb', [(70, 2), (67, 1), (63, 3)]), ('Dm', [(62, 6)]),
      ('Gm', [(67, 3), (70, 1), (74, 1), (72, 1)]), ('Eb', [(70, 3), (67, 3)]), ('C', [(65, 2), (67, 1), (69, 3)]), ('Dm', [(62, 3), (69, 3)])]
IB = [('Dm', [(74, 3), (77, 3)]), ('Bb', [(77, 2), (74, 1), (70, 3)]), ('C', [(72, 3), (74, 3)]), ('Dm', [(77, 3), (81, 3)]),
      ('Eb', [(79, 2), (75, 1), (74, 3)]), ('Dm', [(74, 2), (72, 1), (70, 3)]), ('C', [(72, 2), (70, 1), (69, 3)]), ('Dm', [(74, 6)])]
IC = [('Dm', [(69, 6)]), ('Eb', [(70, 3), (69, 3)]), ('Dm', [(74, 6)]), ('C', [(72, 3), (70, 3)]),
      ('Gm', [(70, 6)]), ('Eb', [(75, 3), (74, 3)]), ('C', [(72, 6)]), ('Dm', [(69, 3), (62, 3)])]
IIN = [('Dm', []), ('Dm', []), ('Dm', [(62, 3), (69, 3)]), ('Eb', [(70, 3), (69, 3)])]
IBRK = [('Dm', []), ('Eb', []), ('Dm', [(69, 3), (69, 3)]), ('Dm', [(62, 6)])]
IOUT = [('Dm', [(62, 3), (69, 3)]), ('Dm', [(62, 6)])]

BANNERS = dict(
    name='iron_banners', seed=3104, E0=0.20, CH=mm.IB_CH, pcs=[0, 2, 3, 5, 7, 9, 10], lufs=-14.5, perc='march', rubato=0.004, lean=1.0, reverb=(2.8, 1.4, 0.9), pad_oct=0, pad_gain=(0.14, 0.10), bus={'gtr': 0.8, 'brass': 1.0, 'perc': 0.7},
    form=[
        S('intro', IIN, 'ostinato', (0.55, 0.8), lead=('horn',), ost=0.5, call=1, drone=1, drums=0.6, tai=0.8),
        S('A1', IA, 'ostinato', (0.82, 0.88), lead=('horn',), ost=0.7, drone=1, drums=0.8, tai=0.9),
        S('A2', IA, 'ostinato', (0.88, 0.92), lead=('horn', 'violin'), ost=0.8, wash=0.3, drone=1, drums=0.9, tai=1.0),
        S('B1', IB, 'ostinato', (0.92, 0.98), lead=('horn', 'violin8'), ost=0.9, wash=0.5, bass=0.6, stab=0.6, drone=1, drums=1.0, tai=1.0),
        S('C1', IC, 'sparse', (0.62, 0.86), lead=('horn',), ost=0.3, wash=0.6, bass=0.6, trem=0.7, choir=0.8, call=1, drone=1, drums=0.4, tai=0.6),
        S('break', IBRK, 'ostinato', (0.7, 0.95), lead=('horn',), ost=0.8, wash=0.4, trem=0.8, drone=1, drums=1.0, tai=1.0),
        S('B2', IB, 'ostinato', (0.95, 1.0), lead=('horn', 'violin8'), ost=1.0, wash=0.6, bass=0.8, stab=0.9, choir=0.8, call=1, drone=1, drums=1.0, tai=1.0),
        S('A3', IA, 'ostinato', (0.95, 1.0), lead=('horn', 'violin'), ost=1.0, wash=0.5, bass=0.7, stab=0.7, choir=0.6, drone=1, drums=1.0, tai=1.0),
        S('B3', IB, 'ostinato', (0.95, 1.0), lead=('horn', 'violin8'), ost=1.0, wash=0.6, bass=0.8, stab=0.9, choir=0.9, drone=1, drums=1.0, tai=1.0),
        S('A4', IA, 'ostinato', (0.95, 0.85), lead=('horn',), ost=0.9, wash=0.4, bass=0.6, drone=1, drums=0.9, tai=1.0),
        S('outro', IOUT, 'ostinato', (0.8, 0.5), lead=('horn',), ost=0.6, wash=0.3, drone=1, drums=0.5, tai=0.8),
    ])

# ------------------------------------------------------------------ Hearth and Rain (F Lydian, 3/4)
RA = [('F', [(69, 3), (72, 3)]), ('G', [(71, 3), (74, 3)]), ('F', [(72, 2), (69, 2), (65, 2)]), ('C', [(67, 6)]),
      ('Dm', [(69, 3), (74, 3)]), ('G', [(74, 2), (71, 2), (67, 2)]), ('C', [(72, 3), (76, 3)]), ('F', [(72, 3), (65, 3)])]
RB = [('Am', [(76, 3), (72, 3)]), ('Dm', [(74, 3), (77, 3)]), ('F', [(81, 3), (77, 3)]), ('C', [(79, 6)]),
      ('Am', [(76, 3), (79, 3)]), ('G', [(77, 3), (74, 3)]), ('G', [(71, 3), (74, 3)]), ('F', [(72, 6)])]
RIN = [('F', []), ('F', [(72, 3), (69, 3)])]
ROUT = [('F', [(72, 3), (65, 3)]), ('F', [])]

HEARTH = dict(
    name='hearth_and_rain', seed=3105, E0=0.30, CH=mm.HR_CH, pcs=[0, 2, 4, 5, 7, 9, 11], lufs=-17.0, perc='heart', rubato=0.015, lean=1.045, reverb=(3.4, 1.7, 1.1), pad_oct=12, pad_gain=(0.22, 0.18), bus={},
    form=[
        S('intro', RIN, 'pick34', (0.5, 0.6), lead=('bell',), wash=0.2, bells=0.6),
        S('A1', RA, 'pick34', (0.70, 0.75), lead=('gtr',), wash=0.25),
        S('A2', RA, 'pick34', (0.75, 0.80), lead=('flute',), wash=0.3, flow=0.4, bass=0.3, drone=1, drums=0.3),
        S('B1', RB, 'pick34', (0.80, 0.85), lead=('violin',), wash=0.35, flow=0.5, bass=0.4, drone=1, drums=0.4, bells=0.5),
        S('A3', RA, 'pick34', (0.82, 0.88), lead=('flute', 'gtr'), wash=0.4, flow=0.6, bass=0.5, drone=1, drums=0.4),
        S('B2', RB, 'pick34', (0.85, 0.90), lead=('violin', 'flute8'), wash=0.45, flow=0.7, bass=0.6, choir=0.3, call=1, drone=1, drums=0.5, bells=0.6),
        S('A4', RA, 'pick34', (0.70, 0.55), lead=('flute',), wash=0.3, flow=0.4, bass=0.3, drone=1, drums=0.2),
        S('outro', ROUT, 'pick34', (0.5, 0.35), lead=('bell',), wash=0.2, bells=0.6),
    ])

PIECES = [LANTERN, HARVEST, CLOISTER, BANNERS, HEARTH]

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--debug']
    out = os.path.join('public', 'music') if len(args) < 1 else args[0]
    want = args[1:]
    for piece in PIECES:
        if not want or piece['name'] in want:
            mm.render(piece, out, debug='--debug' in sys.argv)
