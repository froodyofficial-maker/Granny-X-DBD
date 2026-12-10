# 1.8.0 Christmas music, synthesized here (no samples): a dark music-box take on the Shchedryk / "Carol of the Bells"
# ostinato (Leontovych 1916, public domain) in G minor, with sleigh bells, a cello drone, a choir and deep hits.
#   python3 xmas-music.py menu out.wav     -> the menu loop (56 bars of 3/4, ~60 s, loops seamlessly: rendered twice,
#                                             the second pass is kept so the reverb tail runs into the start)
#   python3 xmas-music.py promo out.wav    -> the 15 s promo score (cues in PROMO below)
#   python3 xmas-music.py trailer2 out.wav -> the second trailer (xmastrailer2.json)
#   python3 xmas-music.py trailer out.wav  -> the trailer score, cut to xmastrailer.json (stingers on the cuts)
import sys, wave
import numpy as np
from scipy.signal import butter, lfilter, fftconvolve

SR = 44100
rng = np.random.default_rng(7)
BPM = 168.0
BEAT = 60.0 / BPM
BAR = 3 * BEAT

def hz(n): return 440.0 * 2 ** ((n - 69) / 12)
N_ = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def m(s):  # 'Bb4' -> MIDI
    n = N_[s[0]]; i = 1
    while i < len(s) and s[i] in 'b#': n += -1 if s[i] == 'b' else 1; i += 1
    return n + 12 * (int(s[i:]) + 1)

def lp(x, fc, o=2): b, a = butter(o, min(fc, SR * 0.45) / (SR / 2)); return lfilter(b, a, x)
def hp(x, fc, o=2): b, a = butter(o, fc / (SR / 2), 'high'); return lfilter(b, a, x)
def bp(x, f1, f2, o=2): b, a = butter(o, [f1 / (SR / 2), min(f2, SR * 0.45) / (SR / 2)], 'band'); return lfilter(b, a, x)

class Mix:
    def __init__(s, dur): s.N = int(dur * SR); s.dry = np.zeros((s.N, 2)); s.wet = np.zeros((s.N, 2))
    def add(s, t, sig, pan=0.0, g=1.0, rev=0.35):
        i = int(round(t * SR))
        if i >= s.N or i + len(sig) <= 0: return
        if i < 0: sig = sig[-i:]; i = 0
        sig = sig[: s.N - i] * g
        L, R = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        s.dry[i:i + len(sig), 0] += sig * L * (1 - rev * 0.5); s.dry[i:i + len(sig), 1] += sig * R * (1 - rev * 0.5)
        s.wet[i:i + len(sig), 0] += sig * L * rev; s.wet[i:i + len(sig), 1] += sig * R * rev

def tt(d): return np.arange(int(d * SR)) / SR

# ---------- instruments ----------
def musicbox(n, d=2.2, det=0.0):
    f = hz(n) * (1 + det); t = tt(d)
    a = np.minimum(1, t / 0.002)
    s = (np.sin(2 * np.pi * f * t) * np.exp(-t * 2.6) + 0.35 * np.sin(2 * np.pi * f * 2.0 * t + 0.3) * np.exp(-t * 5)
         + 0.22 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 14) + 0.12 * np.sin(2 * np.pi * f * 8.9 * t) * np.exp(-t * 30))
    s *= 1 + 0.04 * np.sin(2 * np.pi * 5.2 * t)  # a little wobble: an old box
    return s * a

def bell(n, d=3.5, idx=2.2):  # FM bell / celesta
    f = hz(n); t = tt(d)
    mod = idx * np.exp(-t * 3) * np.sin(2 * np.pi * f * 3.5 * t)
    s = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 1.4) + 0.25 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 3)
    return s * np.minimum(1, t / 0.001)

def sleigh(d=0.22, k=1.0):
    t = tt(d); s = np.zeros(len(t))
    for _ in range(int(14 * k)):  # many tiny jingles
        i = int(rng.uniform(0, 0.05) * SR); L = int(0.03 * SR)
        if i + L > len(s): continue
        f = rng.uniform(5200, 9800); u = np.arange(L) / SR
        s[i:i + L] += np.sin(2 * np.pi * f * u) * np.exp(-u * rng.uniform(90, 160)) * rng.uniform(0.4, 1)
    s += hp(rng.standard_normal(len(t)), 7000) * np.exp(-t * 28) * 0.5
    return s * np.exp(-t * 6)

def cello(n, d, att=0.4):
    f = hz(n); t = tt(d)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.3 * t) * np.minimum(1, t / 0.8)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    s = sum((np.sin(k * ph) / k) * (0.85 ** k) for k in range(1, 14))
    e = np.minimum(1, t / att) * np.minimum(1, (d - t) / 0.35)
    return lp(s, 900) * e

def choir(ns, d, att=0.9, bright=1.0):
    t = tt(d); s = np.zeros(len(t))
    for n in ns:
        for k in range(5):
            f = hz(n) * (1 + rng.uniform(-0.006, 0.006)); ph = rng.uniform(0, 1)
            s += 2 * ((t * f + ph) % 1) - 1
    s = bp(s, 650, 1150) * 1.0 + bp(s, 2400, 3100) * 0.35 * bright + lp(s, 500) * 0.4
    e = np.minimum(1, t / att) * np.minimum(1, (d - t) / 0.8)
    return s * e / max(1, len(ns) * 2.2)

def boom(d=2.6, f0=62, f1=34):
    t = tt(d); f = f1 + (f0 - f1) * np.exp(-t * 5)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6)
    s += lp(rng.standard_normal(len(t)), 400) * np.exp(-t * 14) * 0.9
    return np.tanh(s * 1.4)

def wind(d):
    t = tt(d); w = lp(rng.standard_normal(len(t)), 700, 1)
    sweep = 0.5 + 0.5 * np.sin(2 * np.pi * t / 9.0) * np.sin(2 * np.pi * t / 3.7 + 1)
    return bp(w, 250, 1400) * (0.3 + 0.7 * sweep)

def reverb(x, sec=3.2, damp=5000):
    L = int(sec * SR); t = np.arange(L) / SR
    out = np.zeros_like(x)
    for c in range(2):
        ir = rng.standard_normal(L) * np.exp(-t * 6.9 / sec)
        ir = lp(ir, damp); ir[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR)); ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = fftconvolve(x[:, c], ir)[: len(x)]
    return out

OST = [('Bb', 0, 1), ('A', 1, 0.5), ('Bb', 1.5, 0.5), ('G', 2, 1)]  # note, beat, length

def ostinato(M, bar, octv=5, g=1.0, pan=-0.15, det=0.0, inst=musicbox, shift=0, names=None):
    for i, (nm, b, ln) in enumerate(OST):
        nn = (names[i] if names else nm + str(octv))
        M.add(bar * BAR + b * BEAT, inst(m(nn) + shift, det=det) if inst is musicbox else inst(m(nn) + shift), pan, g)

BASS = ['G2', 'G2', 'F#2', 'F#2', 'F2', 'F2', 'E2', 'E2', 'Eb2', 'Eb2', 'D2', 'D2']  # the falling line under the bells

def finish(M, loud=0.89, sec=3.2):
    wet = reverb(M.wet, sec)
    x = M.dry + wet * 0.9
    x = hp(x.T, 28).T
    x = np.tanh(x / np.max(np.abs(x)) * 1.1) / np.tanh(1.1)
    return x / np.max(np.abs(x)) * loud

# ---------- the menu loop ----------
def menu_pass(M, off):
    bars = 56
    for b in range(bars):
        t0 = off + b * BAR; B = lambda: None
        sec = b // 8  # 7 sections of 8 bars
        # the box plays the ostinato all the way through (it's what the loop is built on)
        Mb = type('X', (), {})
        for i, (nm, bt, ln) in enumerate(OST):
            n = m(nm + '5')
            g = 0.34 if sec in (0, 6) else 0.42
            M.add(t0 + bt * BEAT, musicbox(n, det=0.0015 * np.sin(b)), -0.2, g)
            if sec in (3, 4): M.add(t0 + bt * BEAT + 0.012, musicbox(n + 12, 1.6), 0.35, 0.12)  # sparkle an octave up
        # second voice (a third up) and third voice in the middle sections
        if 2 <= sec <= 5:
            for i, (nm, bt, ln) in enumerate(OST):
                M.add(t0 + bt * BEAT, bell(m(['D5', 'C5', 'D5', 'Bb4'][i]), 2.4, 1.6), 0.3, 0.16)
        if 4 <= sec <= 5:
            for i, (nm, bt, ln) in enumerate(OST):
                M.add(t0 + bt * BEAT, bell(m(['G5', 'F5', 'G5', 'D5'][i]) + 12, 2.0, 1.2), -0.45, 0.08)
        # the falling bass (cello), every 2 bars from section 1
        if 1 <= sec <= 5 and b % 2 == 0:
            n = m(BASS[(b // 2) % 12])
            M.add(t0, cello(n, BAR * 2 + 0.4, 0.5), 0.0, 0.11 if sec < 3 else 0.14, 0.25)
            M.add(t0, cello(n + 12, BAR * 2 + 0.4, 0.7), 0.1, 0.07, 0.3)
        # sleigh bells on every beat (8ths in the loud part)
        if 1 <= sec <= 5:
            for k in range(3 if sec < 4 else 6):
                M.add(t0 + k * BEAT * (1 if sec < 4 else 0.5), sleigh(k=1.0 if k % 3 == 0 else 0.6), 0.55, (0.10 if k == 0 else 0.06) * (1.25 if sec >= 4 else 1), 0.2)
        # choir: a long G minor, then the line falls with the bass (sections 3-5)
        if 3 <= sec <= 5 and b % 4 == 0:
            ch = {'G2': ['G4', 'Bb4', 'D5'], 'F#2': ['F#4', 'A4', 'D5'], 'F2': ['F4', 'Bb4', 'D5'], 'E2': ['E4', 'G4', 'C#5'],
                  'Eb2': ['Eb4', 'G4', 'Bb4'], 'D2': ['D4', 'F#4', 'A4']}[BASS[(b // 2) % 12]]
            M.add(t0, choir([m(x) for x in ch], BAR * 4 + 0.8, 1.0, 0.8 if sec < 5 else 1.1), 0.0, 0.5 if sec < 5 else 0.62, 0.5)
        # deep hits at the top of the loud sections
        if b in (24, 32, 40, 44): M.add(t0, boom(), 0.0, 0.32, 0.25)
    M.add(off, wind(bars * BAR), 0.0, 0.05, 0.2)

def menu(path):
    L = 56 * BAR
    M = Mix(L * 2 + 0.5)
    menu_pass(M, 0); menu_pass(M, L)
    x = finish(M, 0.8)
    a = int(L * SR); x = x[a:a + int(L * SR)]
    write(path, x)
    print('menu loop', round(L, 2), 's')

# ---------- the trailer score (cut list in xmastrailer.json): dark, eerie, a stinger on every cut ----------
def drone(n, d, att=2.0):  # a low bowed cluster that slowly beats against itself
    t = tt(d); s = np.zeros(len(t))
    for k, dt in enumerate([-0.004, 0.0, 0.0035]):
        f = hz(n) * (1 + dt); ph = 2 * np.pi * np.cumsum(f * (1 + 0.003 * np.sin(2 * np.pi * (0.13 + k * 0.05) * t))) / SR
        s += sum(np.sin(j * ph) / j for j in range(1, 9))
    e = np.minimum(1, t / att) * np.minimum(1, (d - t) / 1.0)
    return lp(s, 500) * e / 3

def screech(d=1.6, n=m('C#5')):  # high detuned string cluster, a scrape: the startle
    t = tt(d); s = np.zeros(len(t))
    for k in range(7):
        f = hz(n + rng.choice([-1, 0, 1, 6])) * (1 + rng.uniform(-0.012, 0.012)); vib = 1 + 0.012 * np.sin(2 * np.pi * rng.uniform(6, 9) * t)
        s += 2 * ((np.cumsum(f * vib) / SR) % 1) - 1
    s = bp(s, 900, 5200) + hp(rng.standard_normal(len(t)), 3000) * 0.5 * np.exp(-t * 9)
    return s * np.minimum(1, t / 0.006) * np.exp(-t * 2.4) / 4

def thud(d=1.4):  # a deep, dry hit
    t = tt(d); f = 34 + 50 * np.exp(-t * 18)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2) + lp(rng.standard_normal(len(t)), 220) * np.exp(-t * 25) * 0.8
    return np.tanh(s * 1.6)

def heart(d=0.6):
    t = tt(d); s = np.zeros(len(t))
    for o, a in [(0, 1.0), (0.16, 0.7)]:
        i = int(o * SR); u = t[: len(t) - i]; s[i:] += np.sin(2 * np.pi * (42 + 30 * np.exp(-u * 30)) * u) * np.exp(-u * 14) * a
    return s

def tick(d=0.09, f=3200):
    t = tt(d); return (bp(rng.standard_normal(len(t)), f * 0.7, f * 1.4) * 0.7 + np.sin(2 * np.pi * f * 0.5 * t) * 0.3) * np.exp(-t * 70)

def riser(d):
    t = tt(d); w = rng.standard_normal(len(t)); out = np.zeros(len(t)); seg = int(0.05 * SR)
    for i in range(0, len(t), seg):  # the band rises
        p = i / len(t); out[i:i + seg] = bp(w[i:i + seg + 400], 300 + 4000 * p ** 2, 900 + 9000 * p ** 2)[: len(out[i:i + seg])]
    return out * (t / d) ** 2.2

def trailer(path):
    import json
    E = json.load(open(__file__.rsplit('/', 1)[0] + '/xmastrailer.json')); D = E['dur']; M = Mix(D + 0.5)
    cut = {s['t0']: s.get('sting') for s in E['shots']}
    T = lambda i: E['shots'][i]['t0']
    big = next(s['t0'] for s in E['shots'] if s.get('sting') == 'big'); reveal = next(s['t0'] for s in E['shots'] if s.get('sting') == 'boom')
    tour = next(s['t0'] for s in E['shots'] if s['kind'] == 'tcard'); xm = next(s['t0'] for s in E['shots'] if s['kind'] == 'ui' and s['img'] == 'x_menu.png')
    title = next(s['t0'] for s in E['shots'] if s['kind'] == 'title'); quiet = next(s['t0'] for s in E['shots'] if s['kind'] == 'black' and s['t0'] > xm)
    # act 1 (0 - big): wind, a low tritone drone, the music box alone, out of tune and slowing
    M.add(0, wind(big + 0.4), 0, 0.09, 0.2)
    M.add(0, drone(m('G1'), big, 3.0), 0, 0.3, 0.3); M.add(4.0, drone(m('C#2'), big - 4.0, 3.0), 0.1, 0.18, 0.3)
    t = 1.3; k = 0
    while t < 15.0:
        nm, b, ln = OST[k % 4]; M.add(t, musicbox(m(nm + '5') + (0 if k % 8 < 4 else -1), 2.4, det=-0.006 - 0.001 * (k // 4)), -0.2, 0.28, 0.55)
        t += BEAT * (1.25 + 0.04 * k); k += 1
    # the heart from the carolers on, faster toward the end of the act
    t = 7.7
    while t < big - 0.3:
        p = (t - 7.7) / (big - 7.7); M.add(t, heart(), 0, 0.38 + 0.3 * p, 0.1); t += 0.95 - 0.5 * p
    M.add(15.4, choir([m('G3'), m('Ab3'), m('D4')], big - 15.4, 2.0, 0.6), 0, 0.26, 0.6)
    M.add(big - 2.2, riser(2.2), 0, 0.35, 0.3)
    # stingers on the cuts
    for t0, st in cut.items():
        if st == 'mid': M.add(t0, boom(2.4, 70, 30), 0, 1.0, 0.3); M.add(t0, screech(1.8, m('C#5')), 0.2, 0.75, 0.5)
        elif st == 'small': M.add(t0, thud(1.1), 0, 0.8, 0.25); M.add(t0, screech(0.7, m(rng.choice(['D5', 'G#4', 'C#5']))), rng.uniform(-0.5, 0.5), 0.42, 0.5)
        elif st == 'big': M.add(t0, boom(3.4, 90, 26), 0, 1.0, 0.35); M.add(t0, screech(2.6, m('C#5')), 0, 0.9, 0.6); M.add(t0, screech(2.2, m('G5')), 0.3, 0.5, 0.6)
        elif st == 'thud': M.add(t0, thud(1.4), 0, 0.75, 0.3)
        elif st == 'tick': M.add(t0, thud(0.6), 0, 0.5, 0.2); M.add(t0, bell(m(rng.choice(['G5', 'Bb5', 'D6'])), 1.5, 1.6), rng.uniform(-0.4, 0.4), 0.18, 0.5)
    # act 2: the reveal: the carol returns on the music box with bells, a cello under it
    for b in range(int((tour - reveal) / BAR) + 1):
        t0 = reveal + b * BAR
        for i, (nm, bt, ln) in enumerate(OST):
            M.add(t0 + bt * BEAT, musicbox(m(nm + '5'), 2.2), -0.2, 0.42); M.add(t0 + bt * BEAT, bell(m(['D5', 'C5', 'D5', 'Bb4'][i]), 2.0, 1.8), 0.3, 0.16)
        M.add(t0, cello(m(BASS[b % 12]), BAR + 0.3, 0.2), 0, 0.2, 0.25)
    M.add(reveal, choir([m('G3'), m('D4'), m('Bb4')], tour - reveal + 0.5, 0.6, 0.8), 0, 0.35, 0.6)
    # act 3: the tournament: a clock, a low pulse, the drone again; it tightens
    t = tour; k = 0
    while t < xm:
        M.add(t, tick(0.09, 3200 if k % 2 == 0 else 2500), 0.35 if k % 2 else -0.35, 0.2, 0.2); t += 0.5 - 0.12 * (t - tour) / (xm - tour); k += 1
    t = tour
    while t < xm: M.add(t, thud(0.5), 0, 0.22, 0.1); t += 1.0
    M.add(tour, drone(m('G1'), xm - tour, 1.0), 0, 0.28, 0.3); M.add(tour, cello(m('D3'), xm - tour, 1.5), 0, 0.12, 0.4)
    M.add(xm - 1.2, riser(1.2), 0, 0.25, 0.3)
    # act 4: Christmas: the carol in full, sleigh bells, then a gap
    for b in range(int((quiet - xm) / BAR) + 1):
        t0 = xm + b * BAR
        for i, (nm, bt, ln) in enumerate(OST):
            M.add(t0 + bt * BEAT, musicbox(m(nm + '5')), -0.2, 0.45); M.add(t0 + bt * BEAT, bell(m(['G5', 'F5', 'G5', 'D5'][i]) + 12, 1.6, 1.2), -0.4, 0.12)
        for kk in range(6): M.add(t0 + kk * BEAT * 0.5, sleigh(k=1 if kk % 2 == 0 else 0.6), 0.5, 0.09, 0.2)
        M.add(t0, cello(m(BASS[(b + 4) % 12]), BAR + 0.2, 0.2), 0, 0.18, 0.25)
    # the title: boom, choir, every bell
    M.add(quiet + 0.2, musicbox(m('C#6'), 1.2, det=-0.01), 0.3, 0.3, 0.6)
    M.add(title, boom(3.6, 80, 30), 0, 1.0, 0.35); M.add(title, screech(1.2, m('G5')), 0, 0.3, 0.6)
    M.add(title, choir([m('G3'), m('D4'), m('G4'), m('Bb4'), m('D5')], D - title, 0.05, 1.2), 0, 0.85, 0.6)
    for n, pn in [('G5', -0.3), ('Bb5', 0.2), ('D6', -0.1), ('G6', 0.35)]: M.add(title + rng.uniform(0, 0.02), bell(m(n), 3.6, 2.0), pn, 0.22, 0.5)
    for kk in range(10): M.add(title + kk * BEAT * 0.5, sleigh(0.3, 1.2), 0.5, 0.12 * (1 - kk / 11), 0.3)
    M.add(title + 0.9, musicbox(m('Bb5'), 2.5), -0.2, 0.3); M.add(title + 0.9 + BEAT, musicbox(m('A5'), 2.5), -0.2, 0.25)
    M.add(title + 0.9 + BEAT * 1.5, musicbox(m('Bb5'), 2.5), -0.2, 0.25); M.add(title + 0.9 + BEAT * 2, musicbox(m('G5'), 3.0), -0.2, 0.3)
    x = finish(M, 0.93, 2.8)
    # dead silence in the two black gaps (the big hit rings into the first only through its reverb, cut short)
    for a0, b0 in [(big + 0.55, reveal - 0.01), (quiet, title - 0.01)]:
        a, b = int(a0 * SR), int(b0 * SR); f = int(0.12 * SR); x[a:a + f] *= np.linspace(1, 0.05, f)[:, None]; x[a + f:b] *= 0.05
    fo = int(1.2 * SR); n = int(D * SR); x = x[:n]; x[-fo:] *= np.linspace(1, 0, fo)[:, None]
    write(path, x)
    print('trailer', D, 's')

# ---------- trailer 2 (xmastrailer2.json): colder and more unsettling than the first: no comfort, no carol in full ----------
def braam(d=2.2, root=m('C1')):  # a low brass cluster that opens up and distorts
    t = tt(d); s = np.zeros(len(t))
    for n, a in [(root, 1.0), (root + 12, 0.8), (root + 19, 0.5), (root + 13, 0.45), (root + 24, 0.3)]:
        for dt in (-0.004, 0.004):
            f = hz(n) * (1 + dt); s += a * (2 * ((t * f + rng.uniform()) % 1) - 1)
    env = np.minimum(1, t / 0.05) * np.exp(-t * 1.1)
    cut = 120 + 1800 * np.exp(-t * 2.2)  # the filter closes as it rings
    out = np.zeros(len(t)); seg = int(0.04 * SR)
    for i in range(0, len(t), seg): out[i:i + seg] = lp(s[max(0, i - 2000):i + seg], cut[i])[-len(s[i:i + seg]):]
    return np.tanh(out * env * 2.2) * 0.8

def harmonics(n, d, trem=7.0):  # thin high string harmonics, sul ponticello, trembling
    t = tt(d); s = np.zeros(len(t))
    for k, dn in enumerate([0, 1, 6]):
        f = hz(n + dn) * (1 + rng.uniform(-0.002, 0.002))
        s += np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * 5.5 * t) * 0.6) * (0.6 + 0.4 * np.sin(2 * np.pi * (trem + k * 0.7) * t))
    s += bp(rng.standard_normal(len(t)), hz(n) * 0.9, hz(n) * 1.3) * 0.25
    return s * np.minimum(1, t / 1.2) * np.minimum(1, (d - t) / 0.6) / 3

def whisper(d=1.4):  # breathy formant noise: something says something
    t = tt(d); w = rng.standard_normal(len(t)); out = np.zeros(len(t)); seg = int(0.06 * SR)
    for i in range(0, len(t), seg):
        f1 = rng.uniform(500, 900); f2 = rng.uniform(1300, 2600)
        out[i:i + seg] = (bp(w[i:i + seg + 600], f1, f1 * 1.3) + 0.7 * bp(w[i:i + seg + 600], f2, f2 * 1.25))[: len(out[i:i + seg])]
    amp = np.clip(np.sin(np.pi * t / d), 0, 1) * (0.5 + 0.5 * (np.sin(2 * np.pi * 3.1 * t) > -0.2))
    return lp(out * amp, 5000) * 0.6

def reverse(x, d=None):  # a sound played backwards, swelling into the cut
    return np.flip(x)

def tapestop(n, d=2.4):  # the music box winding down: pitch sinks
    t = tt(d); f = hz(n) * np.exp(-t * 0.55); ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) + 0.35 * np.sin(2 * ph + 0.3) + 0.2 * np.sin(5.4 * ph)
    return s * np.exp(-t * 1.3) * np.minimum(1, t / 0.002)

def shepard(d, up=True):  # endless rise: octave-spaced sines glide up under a bell-shaped spectrum
    t = tt(d); s = np.zeros(len(t)); oct_per_s = 0.35
    for k in range(8):
        pos = (k + (t * oct_per_s if up else -t * oct_per_s)) % 8
        f = 40 * 2 ** pos; a = np.exp(-((pos - 4) ** 2) / 3.0)
        s += np.sin(2 * np.pi * np.cumsum(f) / SR) * a
    return s / 4 * np.minimum(1, t / 1.5)

def metal(d=1.6):  # a struck chain / anvil: inharmonic partials
    t = tt(d); s = np.zeros(len(t))
    for r in [1, 2.76, 5.4, 8.93, 13.3]:
        f = 310 * r * rng.uniform(0.97, 1.03); s += np.sin(2 * np.pi * f * t) * np.exp(-t * (2 + r * 1.2)) / r ** 0.5
    return s * np.minimum(1, t / 0.001) * 0.6

def trailer2(path):
    import json
    E = json.load(open(__file__.rsplit('/', 1)[0] + '/xmastrailer2.json')); D = E['dur']; M = Mix(D + 0.5); SH = E['shots']
    first = lambda f: next(s['t0'] for s in SH if f(s))
    big = first(lambda s: s.get('sting') == 'big'); kil = first(lambda s: s.get('sting') == 'braam')
    words = first(lambda s: s['kind'] == 'words'); tour = first(lambda s: s['kind'] == 'words' and s.get('sub2'))
    xm = first(lambda s: s['kind'] == 'ui' and s.get('img') == 'x_settings.png'); quiet = first(lambda s: s['kind'] == 'black' and s['t0'] > xm)
    title = first(lambda s: s['kind'] == 'title')
    # act 1 (0 - big): wind, a sub drone a tritone apart, harmonics that won't resolve, the music box playing the carol wrong
    M.add(0, wind(big + 0.6), 0, 0.12, 0.2)
    M.add(0, drone(m('F1'), big + 0.2, 4.0), 0, 0.34, 0.3); M.add(2.0, drone(m('B1'), big - 1.8, 4.0), 0.1, 0.24, 0.3)
    M.add(1.0, harmonics(m('E6'), 9.0), -0.4, 0.13, 0.7); M.add(8.0, harmonics(m('F6'), big - 8.0), 0.4, 0.15, 0.7)
    t = 2.0; k = 0
    while t < 12.0:  # each repeat flatter and slower, a note goes missing
        nm, b, ln = OST[k % 4]
        if not (k > 6 and k % 5 == 3):
            M.add(t, musicbox(m(nm + '5') + (0 if k % 8 < 4 else -1), 2.6, det=-0.008 - 0.0025 * (k // 4)), -0.25, 0.3, 0.6)
        t += BEAT * (1.3 + 0.07 * k); k += 1
    M.add(12.0, tapestop(m('G5'), 2.8), -0.25, 0.32, 0.6)
    for w0 in (4.3, 9.1, 14.2, 19.0): M.add(w0, whisper(rng.uniform(0.9, 1.6)), rng.uniform(-0.8, 0.8), 0.16, 0.6)
    t = 8.0
    while t < big - 0.15:  # the heart: slow, then racing
        p = (t - 8.0) / (big - 8.0); M.add(t, heart(), 0, 0.4 + 0.35 * p, 0.1); t += 1.0 - 0.62 * p
    M.add(14.0, shepard(big - 14.0), 0, 0.2, 0.4)
    M.add(big - 1.6, reverse(boom(1.6, 80, 30)), 0, 0.5, 0.2)
    # stingers on the cuts
    for s in SH:
        t0, st = s['t0'], s.get('sting')
        if st == 'mid': M.add(t0, boom(2.4, 70, 30), 0, 1.0, 0.3); M.add(t0, screech(1.8, m('C5')), 0.2, 0.8, 0.5)
        elif st == 'small': M.add(t0, thud(1.0), 0, 0.85, 0.25); M.add(t0, metal(1.2), rng.uniform(-0.6, 0.6), 0.22, 0.6); M.add(t0, screech(0.6, m(rng.choice(['D5', 'G#4', 'C#5']))), rng.uniform(-0.5, 0.5), 0.4, 0.5)
        elif st == 'big': M.add(t0, boom(3.4, 90, 24), 0, 1.0, 0.35); M.add(t0, screech(2.6, m('C5')), 0, 0.95, 0.6); M.add(t0, screech(2.2, m('F#5')), 0.3, 0.6, 0.6)
        elif st == 'braam': M.add(t0, braam(1.6, m(['C1', 'C#1', 'C1', 'D1', 'C#1'][int(t0 * 7) % 5])), 0, 0.9, 0.3); M.add(t0, metal(1.4), rng.uniform(-0.5, 0.5), 0.3, 0.6)
        elif st == 'boom': M.add(t0, boom(3.2, 80, 26), 0, 1.0, 0.35); M.add(t0, braam(2.6, m('C1')), 0, 0.8, 0.4)
        elif st == 'thud': M.add(t0, thud(1.4), 0, 0.8, 0.3); M.add(t0, metal(1.0), 0.3, 0.15, 0.6)
        elif st == 'tick': M.add(t0, thud(0.6), 0, 0.55, 0.2); M.add(t0, tick(0.09, 2800), rng.uniform(-0.4, 0.4), 0.4, 0.3)
    # act 2: the killers: a pulse under the braams, harmonics a semitone apart
    t = kil
    while t < words: M.add(t, thud(0.45), 0, 0.32, 0.1); t += 0.3
    M.add(kil, drone(m('C1'), words - kil + 0.5, 0.4), 0, 0.35, 0.3); M.add(kil, harmonics(m('C6'), words - kil + 0.4, 9), 0, 0.12, 0.7)
    # act 3: the tournament: a clock that speeds up, low pulses, the music box hiding in the reverb, a rise to the end
    t = tour; k = 0
    while t < quiet - 0.2:
        p = (t - tour) / (quiet - tour); M.add(t, tick(0.09, 3200 if k % 2 == 0 else 2400), 0.35 if k % 2 else -0.35, 0.22, 0.2); t += 0.5 - 0.28 * p; k += 1
    t = tour
    while t < quiet - 0.2: M.add(t, heart(), 0, 0.42, 0.1); t += 0.75
    M.add(tour, drone(m('F1'), quiet - tour, 1.0), 0, 0.32, 0.3); M.add(tour + 2.0, harmonics(m('B5'), quiet - tour - 2.0), 0.3, 0.12, 0.7)
    for b in range(int((quiet - tour) / BAR)):
        t0 = tour + b * BAR
        for i, (nm, bt, ln) in enumerate(OST): M.add(t0 + bt * BEAT, musicbox(m(nm + '4') + 12 * (b % 2), 1.8, det=-0.01), 0.45, 0.12, 0.9)
    M.add(tour, shepard(quiet - tour), 0, 0.22, 0.4)
    M.add(quiet - 1.4, reverse(screech(1.4, m('C5'))), 0, 0.5, 0.3)
    # the title: the biggest hit, a choir in a minor cluster, one last broken phrase of the box
    M.add(title, boom(4.0, 90, 24), 0, 1.0, 0.35); M.add(title, braam(3.5, m('C1')), 0, 0.9, 0.4); M.add(title, screech(1.4, m('F#5')), 0, 0.35, 0.6)
    M.add(title, choir([m('C3'), m('G3'), m('C#4'), m('Eb4')], D - title, 0.05, 0.9), 0, 0.7, 0.6)
    M.add(title, harmonics(m('C6'), D - title), 0, 0.12, 0.7)
    for i, (nm, bt, ln) in enumerate(OST): M.add(title + 1.4 + bt * BEAT * 1.6, musicbox(m(nm + '5') - (1 if i == 3 else 0), 3.0, det=-0.012), -0.2, 0.3, 0.6)
    M.add(title + 1.4 + 4 * BEAT * 1.6, tapestop(m('G5'), 2.4), -0.2, 0.25, 0.6)
    x = finish(M, 0.93, 3.2)
    # dead silence in the black gaps (only a tail of reverb)
    for a0, b0 in [(big + 0.6, kil - 0.01), (quiet, title - 0.01)]:
        a, b = int(a0 * SR), int(b0 * SR); f = int(0.12 * SR); x[a:a + f] *= np.linspace(1, 0.04, f)[:, None]; x[a + f:b] *= 0.04
    fo = int(1.4 * SR); n = int(D * SR); x = x[:n]; x[-fo:] *= np.linspace(1, 0, fo)[:, None]
    write(path, x)
    print('trailer2', D, 's')

# ---------- the 15 s promo ----------
def promo(path):
    D = 15.0; M = Mix(D + 0.2)
    # 0-3: the music box alone, slightly out of tune (eerie)
    for b in range(3): ostinato(M, b, g=0.55, det=-0.004 * b, pan=-0.1)
    M.add(0.0, wind(15.0), 0, 0.07, 0.2)
    # 3.0: the hit, the bass + cello, sleigh bells, the box keeps going an octave up with bells
    T3 = 3 * BAR  # 3.21 s
    M.add(T3, boom(3.2, 70, 32), 0, 0.85, 0.3)
    for b in range(3, 10):
        t0 = b * BAR
        ostinato(M, b, g=0.4, pan=-0.2)
        for i, (nm, bt, ln) in enumerate(OST): M.add(t0 + bt * BEAT, bell(m(['D5', 'C5', 'D5', 'Bb4'][i]), 2.2, 1.8), 0.3, 0.2)
        if b >= 6:
            for i, (nm, bt, ln) in enumerate(OST): M.add(t0 + bt * BEAT, bell(m(['G5', 'F5', 'G5', 'D5'][i]) + 12, 1.8, 1.2), -0.4, 0.1)
        for k in range(6 if b >= 6 else 3): M.add(t0 + k * BEAT * (0.5 if b >= 6 else 1), sleigh(k=1 if k % 2 == 0 else 0.6), 0.5, 0.11 if k == 0 else 0.07, 0.2)
        if b % 2 == 1:
            n = m(BASS[(b - 3) % 12]); M.add(t0, cello(n, BAR * 2 + 0.3, 0.2), 0, 0.16, 0.25); M.add(t0, cello(n + 12, BAR * 2 + 0.3, 0.3), 0.1, 0.08, 0.25)
    # choir swell 6.4 -> 10.5, rising
    M.add(6 * BAR, choir([m('G4'), m('Bb4'), m('D5')], 4 * BAR - 0.1, 1.2, 0.9), 0, 0.55, 0.5)
    M.add(6 * BAR, choir([m('G3'), m('D4')], 4 * BAR - 0.1, 1.2, 0.6), 0, 0.35, 0.5)
    for k, t in enumerate([6 * BAR, 8 * BAR]): M.add(t, boom(2.0, 60, 36), 0, 0.55, 0.25)
    # snare-ish riser into the cut (noise roll getting faster)
    r0, r1 = 8 * BAR, 10 * BAR - 0.05
    t = r0
    while t < r1:
        p = (t - r0) / (r1 - r0); M.add(t, hp(rng.standard_normal(int(0.08 * SR)), 1500) * np.exp(-tt(0.08) * 40), 0.0, 0.05 + 0.2 * p, 0.3)
        t += 0.16 * (1 - p) + 0.03
    # 10.7: silence (the cut), one wrong music-box note
    T_STOP = 10 * BAR  # 10.71 s
    M.add(T_STOP + 0.25, musicbox(m('C#6'), 1.4, det=-0.01), 0.3, 0.35, 0.6)
    # 11.35: the title hit: boom + choir + all bells, ringing out to the end
    T_HIT = 11.35
    M.add(T_HIT, boom(3.6, 80, 30), 0, 1.0, 0.35)
    M.add(T_HIT, choir([m('G3'), m('D4'), m('G4'), m('Bb4'), m('D5')], 3.7, 0.05, 1.2), 0, 0.85, 0.6)
    for n, pn in [('G5', -0.3), ('Bb5', 0.2), ('D6', -0.1), ('G6', 0.35)]: M.add(T_HIT + rng.uniform(0, 0.02), bell(m(n), 3.6, 2.0), pn, 0.22, 0.5)
    for k in range(10): M.add(T_HIT + k * BEAT * 0.5, sleigh(0.3, 1.2), 0.5, 0.12 * (1 - k / 11), 0.3)
    M.add(T_HIT + 0.9, musicbox(m('Bb5'), 2.5), -0.2, 0.3); M.add(T_HIT + 0.9 + BEAT, musicbox(m('A5'), 2.5), -0.2, 0.25)
    M.add(T_HIT + 0.9 + BEAT * 1.5, musicbox(m('Bb5'), 2.5), -0.2, 0.25); M.add(T_HIT + 0.9 + BEAT * 2, musicbox(m('G5'), 3.0), -0.2, 0.3)
    # silence before the cut: everything that would still ring at T_STOP is ducked
    x = finish(M, 0.93, 2.6)
    duck = np.ones(len(x)); a, b = int((T_STOP - 0.04) * SR), int((T_HIT - 0.02) * SR)
    duck[a:b] = 0.0; duck[a - int(0.04 * SR):a] = np.linspace(1, 0, int(0.04 * SR))
    # keep the wrong note through the silence (it's in the wet + dry, so add it back dry-ish)
    note = musicbox(m('C#6'), 1.0, det=-0.01) * 0.22; i = int((T_STOP + 0.25) * SR); n_ = min(len(note), b - i)
    x *= duck[:, None]; x[i:i + n_, 0] += note[:n_] * 0.9; x[i:i + n_, 1] += note[:n_] * 1.0
    fo = int(0.6 * SR); x[-fo:] *= np.linspace(1, 0, fo)[:, None]
    write(path, x[: int(D * SR)])
    print('promo', D, 's; cues: hit', round(T3, 2), 'stop', round(T_STOP, 2), 'title', T_HIT)

def write(path, x):
    x = np.clip(x, -1, 1); d = (x * 32767).astype('<i2')
    with wave.open(path, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())

if __name__ == '__main__':
    {'menu': menu, 'promo': promo, 'trailer': trailer, 'trailer2': trailer2}[sys.argv[1]](sys.argv[2])
