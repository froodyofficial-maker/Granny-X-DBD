# 2.0: the sounds of the house and its garden, laid over the 1.9.0 bank (run build.py first if you rebuild that one):
#   (it must be laid over the 1.9.0 bank, not over its own result: git show c2cf1ae:public/audio/sfx.bin, or rebuild it with build.py)
#   python3 garden.py <folder with the .wav clips below>      (FSD50K, only clips their makers released under CC0; listed in CREDITS.md)
import sys, os, json, struct, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample
from concurrent.futures import ThreadPoolExecutor
SR = 44100; W = sys.argv[1]; BANK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/audio/sfx.bin'); rng = np.random.default_rng(4); used = set()
def pcm(b): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', *b[0], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], input=b[1], capture_output=True).stdout, np.float32).astype(float)
cache = {}
def raw(i):
    used.add(i)
    if i not in cache: x = pcm((['-i', f'{W}/{i}.wav'], None)); cache[i] = x / np.abs(x).max()
    return cache[i]
def filt(x, lp=None, hp=None):
    if hp: x = sosfilt(butter(2, hp, 'high', fs=SR, output='sos'), x)
    if lp: x = sosfilt(butter(2, lp, 'low', fs=SR, output='sos'), x)
    return x
def cut(i, a=0, d=None, p=1.0, lp=None, hp=None, fi=.004, fo=.06, g=1.0):
    x = raw(i); x = x[int(a * SR):int((a + d) * SR) if d else None].copy()
    if p != 1: x = resample(x, max(8, int(len(x) / p)))
    x = filt(x, lp, hp); n = len(x); k = min(n // 2, int(fi * SR)); m = min(n // 2, int(fo * SR)); x[:k] *= np.linspace(0, 1, k); x[n - m:] *= np.linspace(1, 0, m) ** 1.5; return x / max(1e-6, np.abs(x).max()) * g
def mix(L):
    y = np.zeros(max(int(t * SR) + len(x) for x, t in L))
    for x, t in L: i = int(t * SR); y[i:i + len(x)] += x
    return y
def tail(sec, dark, seed): r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / n; h = filt(r.standard_normal(n), dark, 120) * np.exp(-t * 6.5) * np.minimum(1, np.arange(n) / (.02 * SR)); return h / np.sqrt((h ** 2).sum())
FAR, HALL = tail(2.6, 1700, 1), tail(1.3, 2400, 2)
def wet(x, ir, k): y = np.concatenate([x, np.zeros(len(ir))]); return y * (1 - k * .5) + fftconvolve(y, ir)[:len(y)] * k
def lev(x, db): # (loudness of its loud part, and never clipped)
    e = np.sqrt(np.convolve(x * x, np.ones(1323) / 1323, 'same')); r = np.sqrt((e[e > e.max() * .25] ** 2).mean()); y = x * 10 ** (db / 20) / max(r, 1e-6); p = np.abs(y).max(); return y if p < .9 else np.tanh(y / p * 1.6) / np.tanh(1.6) * .93
S, LOOPS = {}, {}
def put(n, db, *t): S[n] = [lev(np.asarray(x), db) for x in t]
def steps(i, hp=60, gap=.18, d=.26, lp=None, top=10): # cut a walk into its footsteps
    x = filt(raw(i), None, hp); e = np.sqrt(np.convolve(x * x, np.ones(441) / 441, 'same')); th = np.percentile(e, 60) * 1.5 + e.max() * .10; out = []; last = -9
    for k in range(0, len(e), 110):
        if e[k] > th and k / SR - last > gap: out.append((e[k:k + int(.1 * SR)].max(), k / SR)); last = k / SR
    out = sorted(out, reverse=True)[:top]; return [cut(i, max(0, t - .012), d, hp=hp, lp=lp, fo=.09) for _, t in out]
# ---- feet: grass is a dry swish with a soft heel under it; mud, a dull press; boards, a boot heel
G = steps(362249, 120, .2, .28, top=9); F = [cut(422745, a, .3, hp=300, lp=9000, fi=.03, fo=.15) for a in (0, .05, .72, .8)] + [cut(422739, a, .32, hp=300, lp=9000, fi=.03, fo=.15) for a in (.02, .15, .8, .95)] + [cut(411148, a, .26, hp=250, lp=9000, fi=.02, fo=.12) for a in (.36, .62, .9, 1.17, 1.45, 1.72)]
D = steps(422854, 40, .3, .3, top=4)
fall = lambda x, q: x * np.minimum(1, np.arange(len(x)) / (.012 * SR)) * np.exp(-np.arange(len(x)) / (q * SR)) # (a footfall dies away)
put('step_grass', -24, *[mix([(fall(g, .07) * .8, 0), (fall(F[k % len(F)], .075) * .6, .006), (filt(D[k % len(D)], 260) * .9, 0), (fall(F[(k + 5) % len(F)], .05) * .28, .13)]) for k, g in enumerate(G)])
put('step_dirt', -23, *[mix([(resample(D[k % len(D)], int(len(D[0]) * q)), 0), (F[(k * 3) % len(F)] * .16, .02)]) for k, q in enumerate((1, .94, 1.06, 1, .9, 1.1, .97, 1.03))])
B = steps(405112, 50, .3, .32, top=6) + steps(405114, 50, .3, .3, top=4); put('step_wood', -20, *[wet(mix([(b, 0), (filt(b, 220) * .9, 0)]), HALL, .12) for b in B])
put('board', -24, *[wet(x, HALL, .2) for x in (cut(164494, .8, .45, p=.9), cut(164494, 1.28, .5, p=.85), cut(248258, .28, .4, p=.8), cut(248258, .74, .45, p=.82), cut(248258, 1.68, .5, p=.85), cut(264154, 0, .5, p=.7, lp=3500), cut(264156, 0, .7, p=.72, lp=3500))])
# ---- things in the house
put('creak', -23, *[wet(x, HALL, .45) for x in (cut(104098, .1, 1.9, p=.72, lp=5000, fo=.3), cut(175410, 0, 1.1, p=.62, lp=4200, fo=.25), cut(323723, 0, .6, p=.55, lp=4000, fo=.2), cut(323724, 0, .9, p=.6, lp=4000, fo=.3), cut(264163, 0, 1.0, p=.62, lp=4000, fo=.3), cut(104095, .3, .9, p=.5, lp=3000, fo=.3))])
# ---- things in the garden and the wood: far away, so mostly air and echo
put('owl', -25, wet(mix([(cut(164651, 0, 1.5, p=.92, lp=1500), 0), (cut(164651, 0, 1.5, p=.86, lp=1500, g=.8), 1.9)]), FAR, .6), wet(cut(398734, .9, 2.6, lp=1000, hp=180, fi=.1, fo=.3), FAR, .6), wet(cut(115608, 3.4, 5.2, lp=900, hp=150, fi=.4, fo=.8), FAR, .5))
put('wolf', -27, wet(cut(398430, .8, 6.6, lp=2200, hp=150, fi=.2, fo=.8), FAR, .75), wet(cut(399184, 0, 3.3, lp=1700, hp=150, p=.93, fi=.15, fo=.6), FAR, .8), wet(cut(399186, .4, 3.8, lp=1700, hp=150, p=.95, fi=.1, fo=.8), FAR, .8))
put('caw', -23, wet(cut(418181, .55, 2.1, p=.94, lp=5500), FAR, .4), wet(cut(418181, 6.1, 1.4, p=.9, lp=5500), FAR, .4), wet(cut(418181, 8.3, 1.5, p=.97, lp=5500), FAR, .45))
put('gate', -25, wet(cut(399453, 0, 3.3, p=.86, lp=4200, hp=90, fi=.25, fo=.6), FAR, .5), wet(cut(54269, .6, 4.9, p=.9, lp=4200, hp=90, fi=.05), FAR, .5), wet(cut(394673, 5.2, 5.1, p=.85, lp=3800, hp=90, fi=.3, fo=.6), FAR, .5), wet(cut(399449, 0, 3, p=.9, lp=3600, hp=80, fi=.1, fo=.5), FAR, .5))
put('branch', -24, wet(cut(164472, .1, .5, p=.9, lp=6500), FAR, .35), wet(cut(144890, .9, 1.2, p=.88, lp=6500), FAR, .35), wet(cut(144890, 1.05, .8, p=.72, lp=5000), FAR, .4))
put('bell', -27, wet(cut(426217, 1.6, 8, p=.72, lp=1500, hp=90, fi=.02, fo=3), FAR, .7))
put('gateopen', -16, mix([(wet(cut(399453, 0, 3.3, p=.66, hp=50, fi=.1, fo=.5), HALL, .3), 0), (wet(cut(394673, .5, 1.7, p=.7, hp=50), HALL, .3) * .9, .1), (wet(cut(399449, .3, 2.7, p=.62, hp=40, fo=.6), HALL, .35), 2.4), (wet(cut(54269, 4.7, .9, p=.55, hp=35), FAR, .45) * 1.2, 4.3)]))
# ---- the air: two different stretches of the same place, left and right, so it stands around you
def bed(ids, sec, seg, seed, lp=None, hp=None): # random long pieces faded over each other, wrapped round so that it loops
    r = np.random.default_rng(seed); N = int(sec * SR); y = np.zeros(N); X = int(seg * SR); t = 0; win = np.sin(np.linspace(0, np.pi, X)) ** 1.0
    src = [filt(raw(i), lp, hp) for i in ids]; src = [s / np.sqrt((s ** 2).mean()) for s in src]
    while t < N:
        s = src[r.integers(len(src))]; L = min(X, len(s)); a = r.integers(0, len(s) - L + 1); p = s[a:a + L] * np.sin(np.linspace(0, np.pi, L)); k = (np.arange(L) + t) % N; np.add.at(y, k, p); t += L // 2
    return y / np.sqrt((y ** 2).mean())
def wrap(x, at, N, y): k = (np.arange(len(x)) + int(at * SR)) % N; np.add.at(y, k, x)
T = 38; N = T * SR; st = []
for c in range(2):
    y = bed([405140, 405139], T, 9, 10 + c, 3800, 120) * .30 + bed([182904, 182915, 182923], T, 6.5, 20 + c, 1400, 60) * .42 + bed([400992], T, 7, 30 + c, 900, 50) * .34
    for k, at in enumerate((3, 15, 27)): w = wet(cut((422866, 422865)[k % 2], 0, None, p=.62 + .07 * k, lp=900, fi=.6, fo=1.2), FAR, .5); wrap(w / np.sqrt((w ** 2).mean()) * (.20 if (k + c) % 2 else .09), at + c * .03, N, y)
    q = wet(cut(134772, 1.0, 20, lp=6000, hp=1500, fi=1, fo=1), FAR, .7); q /= np.sqrt((q ** 2).mean()); wrap(q * (.10 if c else .035), 1, N, y); wrap(q * (.03 if c else .09), 19.4, N, y); st.append(y)
def loop(n, db, a): a = np.atleast_2d(a); a = a * 10 ** (db / 20) / np.sqrt((a ** 2).mean()); m = np.abs(a).max(); LOOPS[n] = a if m < .95 else np.tanh(a / m * 1.5) / np.tanh(1.5) * .93
loop('amb_night', -27, np.stack(st)); st = []
T = 31; N = T * SR
for c in range(2):
    y = bed([182899, 182904, 182915, 182923], T, 6, 40 + c, 620, 45) * .5 + bed([400992], T, 7, 50 + c, 320, 40) * .5
    for k, at in enumerate((6, 21)): w = wet(cut((422865, 422866)[k], 0, None, p=.5, lp=520, fi=.8, fo=1.4), HALL, .5); wrap(w / np.sqrt((w ** 2).mean()) * (.22 if (k + c) % 2 else .1), at, N, y)
    st.append(y)
loop('amb_house', -28, np.stack(st))
x = raw(417593); e = np.abs(x); pk = [i for i in range(441, len(x) - 441) if e[i] > .25 and e[i] == e[max(0, i - 15000):i + 15000].max()]; a, b = pk[1] - 2000, pk[1 + 2 * ((len(pk) - 3) // 2)] - 2000; y = filt(x[a:b], 7000, 120); loop('clock', -30, wet(y, HALL, .25)[:len(y)])
x = raw(434548); y = filt(x[int(.25 * SR):int(8.6 * SR)], 6500, 130).copy(); f = int(.12 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); loop('pant', -24, y)
# ---- what happens to you and around you. Each is layered: the crack you hear first, the weight under it, what it leaves behind
B0 = open(BANK, 'rb').read(); n0 = struct.unpack('<I', B0[:4])[0]; OLD = json.loads(B0[4:4 + n0]); was = lambda k, i=0: pcm((['-i', '-'], B0[4 + n0 + OLD[k][i][0]:4 + n0 + OLD[k][i][0] + OLD[k][i][1]]))
def loud(x): e = np.sqrt(np.convolve(x * x, np.ones(1323) / 1323, 'same')); return 20 * np.log10(np.sqrt((e[e > e.max() * .25] ** 2).mean()))
def as_was(k, *t, up=1.0): put(k, np.mean([loud(was(k, i)) for i in range(len(OLD[k]))]) + up, *t) # (as loud as the sound it takes over from)
def low(f0, f1, d, g=1.0): t = np.arange(int(d * SR)) / SR; return np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 18)) / SR) * np.exp(-t * 5.5 / d) * g
pk = lambda i, n, d=.3, before=.012, gap=.25: sorted([(lambda e, L: [L.append((e[k], k / SR)) for k in np.argsort(e[::50])[::-1] * 50 if all(abs(k / SR - q) > gap for _, q in L) and len(L) < n] and [max(0, t - before) for _, t in L])(np.abs(raw(i)), [])][0])
IM, FI, TH, CH, SP = pk(54850, 4, gap=.8), pk(413292, 8, gap=.8), pk(400188, 8, gap=.8), pk(419928, 5, gap=.7), pk(395423, 4, gap=.08)
as_was('swing', *[mix([(cut(i, a, d, p=q, lp=7500, fi=.02, fo=.2), 0), (cut(i, a, d, p=q * .55, lp=1500, fi=.02, fo=.2, g=.5), 0)]) for i, a, d, q in ((402238, .12, .8, .85), (402204, .05, .75, .9), (402203, 0, .6, .85), (402209, .1, .4, .8), (395353, .05, .28, .7), (395342, .05, .4, .72))])
as_was('hit', *[mix([(cut(54850, IM[k % 4], .3, p=.78 + .05 * (k % 3), lp=6500), 0), (cut(413292, FI[k], .22, p=.9, g=.7), .002), (low(110, 48, .22, .9), 0), (cut((361030, 402402)[k % 2], 0, .45, p=.9 + .06 * (k % 3), g=.42), .018), (cut(395423, SP[k % 4], .12, p=.85, g=.3), .012), (cut(348243, 0, .3, g=.5), 0)]) for k in range(6)], up=1.5)
as_was('hitdown', *[wet(mix([(cut(54850, IM[k], .34, p=.62, lp=5000), 0), (cut(369075, 0, .8, p=.9, lp=1800, g=.8), 0), (low(90, 36, .45, 1.1), 0), (cut(166605, .25, .9, p=.9, g=.55), .03), (cut(249811, (.62, .95, 2.5)[k], .5, p=.8, g=.5), .04), (cut(361030, 0, .6, p=.75, g=.5), .05)]), HALL, .12) for k in range(3)], up=1.5)
as_was('thud', *[mix([(cut(400188, TH[k], .4, p=.9, lp=2500), 0), (cut(405705, .04, .35, p=.9, g=.7), 0), (low(70, 38, .25, .6), 0)]) for k in range(5)])
as_was('drop', *[wet(mix([(cut(421478, .05, .9, p=.74 + .05 * k), 0), (cut(386226, 0, .7, p=.55 + .05 * k, g=.9), .01), (low(75, 36, .4, .9), .01), (cut(419928, CH[k], .5, p=.8, g=.6), .05), (cut(406271, 0, .4, p=.8, g=.35), .2), (cut(406271, 0, .3, p=.95, g=.2), .31)]), HALL, .15) for k in range(4)])
as_was('break', *[wet(mix([(cut(354104, 2.24, .5, p=.9 - .08 * k), 0), (cut(419928, CH[(k + 1) % 5], .7, p=.85), .02), (cut(13871, 0, .3, p=.7, g=.8), .01), (cut(164472, .15, .5, p=.85, g=.6), .09), (cut(419928, CH[(k + 3) % 5], .8, p=1.1, g=.4), .2), (cut(386224, .25, 1, p=.9, g=.35), .3)]), HALL, .12) for k in range(4)])
as_was('vault', *[mix([(was('vault', k % len(OLD['vault'])), 0), (cut(250875, (.22, .88, 1.5)[k], .2, p=.85, lp=4000, g=.25), .03), (filt(D[k], 300) * .3, .28)]) for k in range(3)], up=0)
as_was('vaultfast', *[mix([(was('vaultfast', k % len(OLD['vaultfast'])), 0), (cut(250875, (.22, .88, 1.5)[k], .2, p=.8, lp=5000, g=.5), .01), (cut(400188, TH[k], .3, p=1.1, lp=1800, g=.5), .3)]) for k in range(3)], up=.5)
as_was('kick', *[wet(mix([(cut(54850, IM[k], .35, p=.7), 0), (cut(386226, 0, .6, p=.8, g=.8), 0), (cut(386196, .16, .5, p=.8 + .06 * k, g=.35), .01), (low(85, 40, .3, .8), 0)]), HALL, .15) for k in range(3)])
as_was('chest', *[wet(mix([(cut(386207, 0, .18, p=.7, g=.4), 0), (cut(104095, .32, .8, p=q, lp=3200, fi=.05, fo=.2, g=.6), .15), (cut(104098, .2, 1.1, p=q * 1.3, lp=3000, fi=.1, fo=.3, g=.3), .3), (cut(402523, 1.08, .6, p=.75, lp=3500, g=.9), 1.35)]), HALL, .2) for q in (.5, .6)])
as_was('trap', *[wet(mix([(cut(386196, .165, .55, p=q), 0), (cut(386196, .165, .5, p=q * 1.5, g=.5), .004), (cut(54850, IM[1], .2, p=1.2, g=.6), 0), (cut(386213, .03, .5, p=.9, g=.5), .03), (cut(395423, SP[0], .3, p=.8, g=.5), .01)]), HALL, .15) for q in (.82, .95)])
as_was('trapset', *[mix([(cut(386203, 0, .3, p=.7, g=.6), 0), (cut(386207, 0, .2, p=.6, g=.7), .32), (cut(386196, .165, .5, p=q, g=.5), .62), (cut(386213, .1, .5, p=.8, g=.4), .7)]) for q in (1.2, 1.35)])
as_was('chain', *[wet(mix([(cut(386213, .03, .6, p=q), 0), (cut(386173, 0, .75, p=q, g=.8), .1), (cut(386173, .1, .7, p=q * .85, g=.6), .55)]), HALL, .2) for q in (.8, .9, 1)])
# (2.0.1: these two had a roar and a shriek in them)
as_was('sacrifice', wet(mix([(cut(400866, .02, 1.6, p=.42, lp=900), 0), (low(46, 24, 2.6, 1.2), 0), (cut(386213, .03, .7, p=.55, g=.6), .15), (cut(399453, 0, 3.3, p=.45, lp=1400, fi=.5, fo=1.5, g=.5), .4), (cut(249811, .62, 1.0, p=.55, g=.5), .7), (cut(386173, 0, .8, p=.6, g=.45), 2.1), (cut(400866, 1.75, 1.5, p=.38, lp=700, g=.7), 3.0)]), FAR, .55))
as_was('spotted', *[wet(mix([(cut(369075, 0, 1.6, p=.5, lp=1200), 0), (low(62, 27, 1.5, 1.2), 0), (cut(399449, .3, 2.4, p=q, lp=2200, fi=.02, fo=1.2, g=.55), .02), (cut(400866, .02, 1.4, p=.6, lp=1600, g=.5), 0)]), FAR, .45) for q in (.42, .5, .36)])
as_was('gen', wet(mix([(cut(156358, 0, 7.5, p=.92, lp=7000, fi=.01, fo=3), 0), (cut(386226, 0, .6, p=.6, g=.5), 0)]), FAR, .18))
x = filt(raw(398675), 6500, 45); x = x[:len(x) // 2 * 2]; f = int(.05 * SR); y = x[f:].copy(); y[-f:] = y[-f:] * np.linspace(1, 0, f) + x[:f] * np.linspace(0, 1, f); b2 = resample(filt(raw(222805), 900, 40), int(len(raw(222805)) * 1.05)); y = y + np.resize(np.concatenate([b2, b2[::-1]]), len(y)) / np.abs(b2).max() * .12 * np.abs(y).max(); loop('gen_run', loud(was('gen_run')) - .5, y)
T, t = 15.0, .15; y = np.zeros(int(T * SR)); r = np.random.default_rng(6); kit = [(386203, 0, .35), (386207, 0, .5), (386205, .3, .7), (386205, 1.9, .6), (386205, 3.3, .6), (399011, .02, .45), (265311, 5.9, .9), (265311, 13.2, 1.1), (265311, 21, 1.0), (386196, .165, .4), (386207, 0, .5), (386203, 0, .35)]
while t < T - 1.3:
    i, a, d = kit[r.integers(len(kit))]; z = cut(i, a, d, p=.86 + r.random() * .2, lp=8500, fo=.12, g=(.5 if i == 265311 else .32 if i == 386196 else 1) * (.6 + r.random() * .4)); k = int(t * SR); y[k:k + len(z)] += z[:len(y) - k]; t += d + .1 + r.random() * .5
loop('gen_fix', loud(was('gen_fix')), wet(y, HALL, .12)[:len(y)])
# ---- into the bank
def enc(x, kb): x = np.atleast_2d(x); return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kb}k', '-f', 'mp3', '-'], input=x.T.astype('<f4').tobytes(), capture_output=True).stdout
b = open(BANK, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; old = json.loads(b[4:4 + n]); base = 4 + n; hd, blob = {}, b''
def add(k, data, lp=None):
    global blob; hd.setdefault(k, []).append([len(blob), len(data)] + (lp or [])); blob += data
if '-v' in sys.argv: # (how loud the old ones were, to sit beside them)
    for k in S: print(k, 'new', [round(20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9), 1) for x in S[k]][:4], 'old', [round(20 * np.log10(np.sqrt((pcm((['-i', '-'], b[base + o[0]:base + o[0] + o[1]])) ** 2).mean()) + 1e-9), 1) for o in old.get(k, [])][:4])
for k, v in old.items():
    if k not in S and k not in LOOPS and k not in ('roar', 'laugh', 'grunt', 'screech'): # (killers have no voice since 2.0.1)
        for o in v: add(k, b[base + o[0]:base + o[0] + o[1]], o[2:])
jobs = [(k, x, None, 96) for k, t in S.items() for x in t] + [(k, np.concatenate([a[:, -8820:], a, a[:, :8820]], 1), [.2, round(.2 + a.shape[1] / SR, 5)], 112 if len(a) > 1 else 72) for k, a in LOOPS.items()]
with ThreadPoolExecutor(4) as ex: E = list(ex.map(lambda j: enc(j[1], j[3]), jobs))
for (k, _, lp, _), e in zip(jobs, E): add(k, e, lp)
h = json.dumps(hd, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(BANK if '-n' not in sys.argv else '/tmp/sfx.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob)
if '-w' in sys.argv:
    from scipy.io import wavfile
    for k, t in [*S.items(), *((k, [a]) for k, a in LOOPS.items())]:
        for i, x in enumerate(t): wavfile.write(f'{W}/../o_{k}_{i}.wav', SR, (np.atleast_2d(x).T * 32767).astype('<i2'))
print({k: len(v) for k, v in S.items()}, {k: (a.shape[0], round(a.shape[1] / SR, 1)) for k, a in LOOPS.items()}, len(blob) // 1024, 'KB'); print('clips', sorted(used))
