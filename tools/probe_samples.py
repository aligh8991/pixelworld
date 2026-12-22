"""
Sound-source probe for the music studio: what can the build machine do with real sampled instruments?

It checks, on the GitHub Actions machine, and writes everything it finds to docs/probe/report.txt:
  1. FluidSynth and the GM SoundFont from apt (FluidR3_GM);
  2. a download of the Sonatina Symphonic Orchestra SoundFont (free orchestral samples: strings, horns, choir, harp, timpani, woodwinds; CC Sampling Plus 1.0);
  3. a download of GeneralUser GS (a small GM SoundFont);
  4. a short test piece (strings, horn, choir, harp, timpani) rendered with each SoundFont that works, with its level and length.
"""
import os, sys, struct, subprocess, json, wave, shutil, re
import numpy as np

OUT = os.path.join('docs', 'probe')
os.makedirs(OUT, exist_ok=True)
REP = []

def log(*a):
    s = ' '.join(str(x) for x in a)
    print(s, flush=True)
    REP.append(s)

def run(cmd, timeout=900):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return r.returncode, (r.stdout + r.stderr)[-1500:]
    except Exception as e:
        return -1, 'ERR %s' % e

def sf2_presets(path):
    # read the preset headers of a SoundFont 2 file without loading the samples
    with open(path, 'rb') as f:
        head = f.read(12)
        if head[:4] != b'RIFF' or head[8:12] != b'sfbk':
            return None
        size = struct.unpack('<I', head[4:8])[0]
        end = 8 + size
        pos = 12
        while pos < end:
            f.seek(pos)
            h = f.read(8)
            if len(h) < 8:
                break
            cid, csz = h[:4], struct.unpack('<I', h[4:8])[0]
            if cid == b'LIST':
                typ = f.read(4)
                if typ == b'pdta':
                    p2, e2 = pos + 12, pos + 8 + csz
                    while p2 < e2:
                        f.seek(p2)
                        sh = f.read(8)
                        sid, ssz = sh[:4], struct.unpack('<I', sh[4:8])[0]
                        if sid == b'phdr':
                            data = f.read(ssz)
                            out = []
                            for i in range(0, ssz - 38, 38):
                                name = data[i:i + 20].split(b'\0')[0].decode('latin1')
                                preset, bank = struct.unpack('<HH', data[i + 20:i + 24])
                                out.append((bank, preset, name))
                            return out
                        p2 += 8 + ssz + (ssz & 1)
            pos += 8 + csz + (csz & 1)
    return []

def vlq(n):
    b = [n & 0x7F]
    n >>= 7
    while n:
        b.append((n & 0x7F) | 0x80)
        n >>= 7
    return bytes(reversed(b))

def write_midi(path, tracks, ppq=480, bpm=76):
    # tracks: list of (channel, program, [(start_beats, dur_beats, pitch, velocity)])
    chunks = []
    meta = b'\x00\xff\x51\x03' + struct.pack('>I', int(60e6 / bpm))[1:] + b'\x00\xff\x58\x04\x04\x02\x18\x08' + b'\x00\xff\x2f\x00'
    chunks.append(b'MTrk' + struct.pack('>I', len(meta)) + meta)
    for ch, prog, notes in tracks:
        ev = []
        for s, d, p, v in notes:
            ev.append((int(s * ppq), 1, p, v))
            ev.append((int((s + d) * ppq), 0, p, 0))
        ev.sort(key=lambda e: (e[0], e[1]))
        data = b'\x00' + bytes([0xC0 | ch, prog])
        t = 0
        for tick, on, p, v in ev:
            data += vlq(tick - t) + bytes([(0x90 if on else 0x80) | ch, p, v])
            t = tick
        data += b'\x00\xff\x2f\x00'
        chunks.append(b'MTrk' + struct.pack('>I', len(data)) + data)
    with open(path, 'wb') as f:
        f.write(b'MThd' + struct.pack('>IHHH', 6, 1, len(chunks), ppq) + b''.join(chunks))

def test_notes():
    # eight bars in D Phrygian-Aeolian colours: Dm, Bb, C, Dm | Dm, Eb, C, Dm   (four beats a bar)
    chords = [(38, [50, 53, 57]), (34, [50, 53, 58]), (36, [52, 55, 60]), (38, [50, 53, 57]), (38, [50, 53, 57]), (39, [51, 55, 58]), (36, [52, 55, 60]), (38, [50, 53, 57])]
    mel = [(0, 3, 69), (3, 1, 70), (4, 3, 74), (7, 1, 72), (8, 4, 70), (12, 3, 69), (15, 1, 67), (16, 4, 65), (20, 3, 69), (23, 1, 70), (24, 4, 75), (28, 4, 74)]
    strings = [(b * 4, 4, p, 70) for b, (r, ch) in enumerate(chords) for p in ch]
    bass = [(b * 4, 4, r, 80) for b, (r, ch) in enumerate(chords)]
    horn = [(s, d, p - 12, 85) for s, d, p in mel]
    choir = [(b * 4, 4, p - 12, 60) for b, (r, ch) in enumerate(chords) for p in ch[:2]]
    harp = [(b * 4 + k * 0.5, 0.5, ch[k % 3] + 12, 60) for b, (r, ch) in enumerate(chords) for k in range(8)]
    timp = [(b * 4 + k, 1, 38, 90 if k == 0 else 60) for b in range(0, 8, 1) for k in (0, 2) if b >= 4]
    return dict(strings=strings, bass=bass, horn=horn, choir=choir, harp=harp, timp=timp)

def render_test(sf2, programs, name):
    notes = test_notes()
    tracks = [(i, programs[k], notes[k]) for i, k in enumerate(['strings', 'bass', 'horn', 'choir', 'harp', 'timp'])]
    mid = os.path.join(OUT, name + '.mid')
    wav = os.path.join(OUT, name + '.wav')
    write_midi(mid, tracks)
    rc, out = run(['fluidsynth', '-ni', '-g', '1.0', '-r', '44100', '-F', wav, sf2, mid], 600)
    if not os.path.exists(wav):
        log('  render failed:', rc, out[-400:])
        return
    with wave.open(wav) as w:
        n, ch, fs = w.getnframes(), w.getnchannels(), w.getframerate()
        d = np.frombuffer(w.readframes(n), dtype=np.int16).reshape(-1, ch) / 32768.0
    log('  rendered %s: %.1f s, peak %.1f dBFS, rms %.1f dBFS' % (name, n / fs, 20 * np.log10(abs(d).max() + 1e-9), 20 * np.log10(np.sqrt((d ** 2).mean()) + 1e-9)))
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '4', os.path.join(OUT, name + '.ogg')])
    os.remove(wav)

def pick(presets, *words, bank=0):
    for b, p, n in presets:
        if b == bank and all(w.lower() in n.lower() for w in words):
            return p, n
    return None, None

log('== environment')
log(run(['fluidsynth', '--version'])[1].strip().splitlines()[:2])
log('ffmpeg:', shutil.which('ffmpeg'))

log('== 1. FluidR3_GM from apt')
fr3 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
if os.path.exists(fr3):
    log('  found, %.1f MB' % (os.path.getsize(fr3) / 1e6))
    render_test(fr3, dict(strings=48, bass=43, horn=60, choir=52, harp=46, timp=47), 'fluidr3')
else:
    log('  not found')

log('== 2. Sonatina Symphonic Orchestra SoundFont')
sso = None
for url in ('https://musical-artifacts.com/artifacts/893/Sonatina_Symphonic_Orchestra.sf2', 'https://musical-artifacts.com/artifacts/893/Sonatina_Symphonic_Orchestra_Full.sf2'):
    rc, out = run(['curl', '-L', '--fail', '--silent', '--show-error', '--max-time', '1200', '-o', 'sso.sf2', url], 1300)
    ok = os.path.exists('sso.sf2') and os.path.getsize('sso.sf2') > 1e7
    log('  ', url, 'rc', rc, 'size', os.path.getsize('sso.sf2') if os.path.exists('sso.sf2') else None, out.strip()[:200])
    if ok:
        pr = sf2_presets('sso.sf2')
        if pr:
            sso = pr
            break
        log('   not a SoundFont file')
if sso:
    with open(os.path.join(OUT, 'sso_presets.txt'), 'w') as f:
        for b, p, n in sso:
            f.write('bank %d preset %d  %s\n' % (b, p, n))
    log('  presets:', len(sso))
    sel = {}
    for key, words in (('strings', ('violi', 'sus')), ('bass', ('celli', 'sus')), ('horn', ('horns', 'sus')), ('choir', ('chorus', 'male')), ('harp', ('harp',)), ('timp', ('timp',))):
        p, n = pick(sso, *words)
        if p is None:
            p, n = pick(sso, words[0])
        sel[key] = p
        log('  ', key, '->', p, n)
    if all(v is not None for v in sel.values()):
        render_test('sso.sf2', sel, 'sso')
else:
    log('  no usable download')

log('== 3. GeneralUser GS')
rc, out = run(['gh', 'api', 'repos/mrbumpy409/GeneralUser-GS/git/trees/main?recursive=1', '--jq', '.tree[].path'])
paths = [l for l in out.splitlines() if l.lower().endswith('.sf2')] if rc == 0 else []
log('  sf2 paths in the repository:', paths[:5], 'rc', rc)
if paths:
    url = 'https://github.com/mrbumpy409/GeneralUser-GS/raw/main/' + paths[0].replace(' ', '%20')
    rc, out = run(['curl', '-L', '--fail', '--silent', '--show-error', '--max-time', '600', '-o', 'gugs.sf2', url], 700)
    log('  download rc', rc, 'size', os.path.getsize('gugs.sf2') if os.path.exists('gugs.sf2') else None, out.strip()[:200])
    if os.path.exists('gugs.sf2') and sf2_presets('gugs.sf2'):
        render_test('gugs.sf2', dict(strings=48, bass=43, horn=60, choir=52, harp=46, timp=47), 'generaluser')

with open(os.path.join(OUT, 'report.txt'), 'w') as f:
    f.write('\n'.join(REP) + '\n')
