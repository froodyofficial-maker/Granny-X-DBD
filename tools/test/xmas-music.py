# 1.8.0 Christmas music, synthesized here (no samples): a dark music-box take on the Shchedryk / "Carol of the Bells"
# ostinato (Leontovych 1916, public domain) in G minor, with sleigh bells, a cello drone, a choir and deep hits.
#   python3 xmas-music.py menu out.wav     -> the menu loop (56 bars of 3/4, ~60 s, loops seamlessly: rendered twice,
#                                             the second pass is kept so the reverb tail runs into the start)
#   python3 xmas-music.py promo out.wav    -> the 15 s promo score (cues in PROMO below)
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
    {'menu': menu, 'promo': promo}[sys.argv[1]](sys.argv[2])
