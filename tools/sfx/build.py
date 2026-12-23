# 1.9.0: every sound effect in the game, mixed from real CC0 recordings -> public/audio/sfx.bin (header JSON + MP3s), read by audio.js.
#   python3 build.py <folder with the opengameart-sound-effect* checkouts (github.com/zuujis-cc0)> [only,these]   (needs ffmpeg numpy scipy)
# A sound = layers [L(file, start, length, gain, at, pitch, lp, hp)], several takes each. Sources are listed in CREDITS.md.
import sys, os, glob, json, struct, subprocess, tempfile, zlib
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from concurrent.futures import ThreadPoolExecutor
SR = 44100; ROOT = sys.argv[1]; ONLY = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/audio/sfx.bin')
FILES = {}
for f in glob.glob(ROOT + '/opengameart-sound-effect*/**/*', recursive=True):
    if f.endswith(('.wav', '.ogg', '.mp3', '.flac')): FILES.setdefault('/'.join([f[len(ROOT):].strip('/').split('/')[1], os.path.basename(f)]), f)
def find(k):
    if k in FILES: return FILES[k]
    p, n = k.split('/'); c = [v for a, v in FILES.items() if a.startswith(p) and (a.split('/')[1] == n or a.split('/')[1].rsplit('.', 1)[0].replace('.mp3', '') == n)]
    if not c: raise SystemExit('no file ' + k)
    return c[0]
cache = {}; used = set()
def raw(k):
    if k not in cache:
        f = find(k); used.add(k.split('/')[0])
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-t', '60', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(np.float64)
        cache[k] = x / max(1e-6, np.abs(x).max())
    return cache[k]
def filt(x, lp=None, hp=None):
    if hp: x = sosfilt(butter(2, hp, 'high', fs=SR, output='sos'), x)
    if lp: x = sosfilt(butter(2, min(lp, 20000), 'low', fs=SR, output='sos'), x)
    return x
def pitch(x, p): # tape-style: speed and pitch together
    n = max(8, int(len(x) / p)); return np.interp(np.arange(n) * p, np.arange(len(x)), x)
def trim(x, th=0.012):
    a = np.nonzero(np.abs(x) > th * np.abs(x).max())[0]; return x[max(0, a[0] - 40):] if len(a) else x
def L(k, ss=0, d=None, g=1, at=0, p=1, lp=None, hp=None, fi=0.002, fo=None, rev=False, tr=True):
    x = raw(k)[int(ss * SR):]; x = x[:int(d * SR)] if d else x
    x = x / max(1e-6, np.abs(x).max()); x = trim(x) if tr else x; x = pitch(x, p); x = filt(x, lp, hp); x = x[::-1] if rev else x
    n = len(x); a = min(n, int(fi * SR)); b = min(n, int((fo if fo is not None else min(0.12, n / SR * 0.4)) * SR)); x = x.copy()
    if a: x[:a] *= np.linspace(0, 1, a)
    if b: x[-b:] *= np.linspace(1, 0, b) ** 1.5
    return np.concatenate([np.zeros(int(at * SR)), x * g])
def sub(f0=62, f1=34, d=0.35, g=1, at=0): # felt more than heard
    t = np.arange(int(d * SR)) / SR; f = f1 + (f0 - f1) * np.exp(-t * 14); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4.5 / d) * np.minimum(1, t * 400); return np.concatenate([np.zeros(int(at * SR)), x * g])
rng = np.random.default_rng(5)
def ir(sec, dark=4500, seed=1):
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR; x = r.standard_normal(n) * np.exp(-6.2 * t / sec); x = filt(x, dark, 180); x[:int(.004 * SR)] *= 0; return x / np.sqrt((x ** 2).sum())
IRS = ir(0.7); IRL = ir(2.6, 3200, 2)
def mix(layers, wet=0.0, big=False, drive=1.2, tail=None):
    n = max(map(len, layers)); y = np.zeros(n)
    for l in layers: y[:len(l)] += l
    if wet: r = fftconvolve(y, IRL if big else IRS); r *= wet; r[:n] += y; y = r
    y = y / max(1e-6, np.abs(y).max()); y = np.tanh(y * drive) / np.tanh(drive)
    e = np.abs(y); a = np.nonzero(e > 0.004)[0]; y = y[:a[-1] + 200] if len(a) else y
    if tail: y = y[:int(tail * SR)]
    m = min(len(y) // 3, int(0.03 * SR)); y[-m:] *= np.linspace(1, 0, m); return y
def loudness(x, db):
    h = int(0.05 * SR); e = np.convolve(filt(x, 9000, 90) ** 2, np.ones(h) / h, 'same')[::h // 4]; r = np.sqrt(np.sort(e)[-max(1, len(e) // 5):].mean()); y = x * 10 ** (db / 20) / max(1e-6, r); pk = np.abs(y).max(); return y * min(1, 0.97 / pk) if pk > 0.97 else y
S = {}
def snd(name, db, *takes): S[name] = [loudness(t, db) for t in takes] if not ONLY or name in ONLY else []
on = lambda n: not ONLY or n in ONLY
W = '100-cc0-metal-and-wood-sfx/'; C = '100-cc0-sfx/'; B = '75-cc0-breaking-falling-hit-sfx/'; H = '37-hitspunches/'; K = '35-wooden-crackshitsdestructions/'; WS = '68-workshop-sounds/workshop - '; D = 'door-open-door-close-set/qubodup-'
# ---- interface
if on('click'): snd('click', -27, *[mix([L(a, g=1, d=.09, lp=5200), L(b, g=.45, d=.12, lp=2600)]) for a, b in ((C + 'switch_01', W + 'wood_misc_08'), (C + 'switch_02', W + 'wood_hit_05'))])
if on('hover'): snd('hover', -36, *[mix([L(C + p, d=.09, lp=3500, hp=300)]) for p in ('paper_01', 'paper_02')])
if on('back'): snd('back', -27, mix([L(C + 'switch_01', p=.75, d=.12, lp=3500), L(W + 'wood_close_01', g=.5, lp=1800)]))
if on('reward'): snd('reward', -21, mix([L(C + 'switch_02', g=.35, p=.8), L('ui-sound-effects-button-clicks-user-feedback-notifications/ding_deep', g=.8, at=.05, lp=4200), L('ui-sound-effects-button-clicks-user-feedback-notifications/chimes', g=.22, at=.18, lp=5000), sub(80, 48, .5, .5)], .35, True))
# ---- skill checks
if on('sc-warn'): snd('sc-warn', -19, mix([L('hammer-on-anvil/forger_0', d=.7, p=1.3, hp=900, g=.8), L(C + 'switch_02', g=.8, lp=4000)], .25))
if on('sc-good'): snd('sc-good', -22, *[mix([L(WS + 'ratchet1', s, .16, g=1, hp=400), L(W + 'metal_hit_04', g=.35, lp=3500), sub(110, 70, .14, .4)], .12) for s in (.03, .38, .73)])
if on('sc-great'): snd('sc-great', -20, mix([L(W + 'metal_hit_02', g=.7, hp=300), L('hammer-on-anvil/forger_0', d=1.1, p=1.6, hp=1200, g=.45, at=.02), sub(120, 60, .2, .6)], .3))
# ---- weapons and hits
if on('swing'): snd('swing', -20, *[mix([L('air-woosh-move/air_move', p=p, g=1, fi=.03), L('20-sword-sound-effects-attacks-and-clashes/' + s, g=.35, lp=2600, p=.8)]) for p, s in ((1.5, 'sword.1'), (1.75, 'sword.3'), (1.35, 'sword.5'), (1.6, 'sword.7'))])
hits = [('hit19', 'Wet Break 1'), ('hit21', 'Wet Break 2'), ('hit24', 'Wet Break 4'), ('hit35', 'Wet Break 5'), ('hit36', 'Wet Break 3')]
if on('hit'): snd('hit', -12, *[mix([L(H + a, g=1), L('fleshy-bone-breaksnap-sfx/' + b, g=.5, at=.012, lp=6500), L('8-wet-squish-slurp-impacts/impactsplat0%d' % (i + 1), g=.4, at=.03, d=.7), sub(75, 38, .3, .8)], .1, drive=1.8) for i, (a, b) in enumerate(hits)])
if on('hitdown'): snd('hitdown', -10, *[mix([L(H + a, g=1, p=.86), L('deep-bone-crackbreak-sfx/Deep Break %d' % (i + 1), g=.8, at=.02), L('fleshy-bone-breaksnap-sfx/Wet Break %d' % (i + 6), g=.55, at=.05), L('12-wet-towel-hittingfallingpunching-floor-sounds/wet_towel_on_floor-0%d' % (i + 1), g=.7, at=.42, p=.8), sub(60, 28, .7, 1)], .18, True, 2) for i, a in enumerate(('hit37', 'hit33', 'hit20'))])
if on('thud'): snd('thud', -15, *[mix([L('12-wet-towel-hittingfallingpunching-floor-sounds/wet_towel_on_floor-%02d' % a, g=.8, p=.8, lp=2500), L(B + 'bfh1_hit_07', g=.7, p=.85 + i * .06), sub(70, 36, .28, .8)], .08) for i, a in enumerate((3, 5, 7, 10))])
if on('thunk'): snd('thunk', -18, *[mix([L(W + a, g=1), L(W + b, g=.5, lp=2200)], .08) for a, b in (('wood_hit_07', 'wood_misc_07'), ('wood_hit_09', 'wood_slam_04'), ('wood_misc_06', 'wood_hammer_01'), ('wood_hammer_02', 'wood_close_02'))])
if on('trapset'): snd('trapset', -20, *[mix([L(WS + 'ratchet1', s, .75, g=.8), L(W + 'metal_spring_01', g=.6, at=.55), L(W + 'metal_close_01', g=.6, at=.7)], .1) for s in (.38, 1.41)])
if on('trap'): snd('trap', -11, *[mix([L(W + a, g=1), L(W + 'metal_hit_02', g=.8, at=.004), L(W + 'metal_spring_02', g=.5, at=.01), L('deep-bone-crackbreak-sfx/Deep Break %d' % b, g=.9, at=.03), L('fleshy-bone-breaksnap-sfx/Wet Break %d' % b, g=.5, at=.05), sub(80, 40, .25, .7)], .16, drive=1.8) for a, b in (('metal_slam_01', 4), ('metal_sheet_05', 7))])
if on('stun'): snd('stun', -12, *[mix([L(K + 'impactwood' + a, d=1.1, g=1), L(H + 'hit22', g=.8), sub(70, 34, .5, .9)], .15, drive=1.7) for a in ('07', '14')])
# ---- wood: pallets, windows, doors
if on('drop'): snd('drop', -11, *[mix([L(K + a, d=1.6, g=1), L(W + b, g=.6, at=.01), sub(72, 36, .4, .9)], .15, True, 1.7) for a, b in (('impactwood24', 'wood_slam_02'), ('impactwood09', 'wood_falling_01'), ('impactwood23', 'wood_slam_03'))])
if on('break'): snd('break', -12, *[mix([L(K + a, d=2.2, g=1), L(K + b, g=.8, at=.1), L(W + 'wood_breaking_01', g=.7, at=.22), L(B + 'bfh1_wood_falling_01', g=.6, at=.5), L(K + 'impactwood13', d=1, g=.5, at=.32), sub(68, 36, .35, .7)], .12, drive=1.7) for a, b in (('crack02', 'crack05'), ('crack04', 'crack01'), ('crack06', 'crack03'))])
CL = 'fantasy-weapons-and-apparel-sfx-library/'
if on('vault'): snd('vault', -20, *[mix([L('fabric-rustling/rustling', s, .5, g=.7, hp=250), L(W + 'wood_misc_04', g=.6, at=.1), L('fantozzis-footsteps-grasssand-stone/Fantozzi-SandL%d' % i, g=.7, at=.42, p=.8), sub(80, 45, .18, .5, .42)], .06) for i, s in ((1, .7), (2, 5.2), (3, 9.8))])
if on('vaultfast'): snd('vaultfast', -14, *[mix([L(W + a, g=1), L('fabric-rustling/rustling', s, .4, g=.8, hp=250, p=1.2), L('fantozzis-footsteps-grasssand-stone/Fantozzi-SandR%d' % i, g=.9, at=.3, p=.75), L(W + 'wood_squeak_01', g=.35, at=.05), sub(75, 40, .22, .8, .3)], .1, drive=1.5) for i, s, a in ((1, 1.9, 'wood_slam_01'), (2, 6.2, 'wood_hit_08'), (3, 10.4, 'wood_misc_01'))])
if on('chest'): snd('chest', -19, *[mix([L('creaky-door-hinge-spooky/creaky_door_hinge', s, 1.7, g=.8, p=p), L(W + 'lock_open_01', g=.7), L(C + 'wooded_box_open', g=.8, at=.35)], .15) for s, p in ((0, 1), (.6, .85))])
if on('creak'): snd('creak', -25, *[mix([L('creaky-door-hinge-spooky/creaky_door_hinge', s, d, p=p, lp=4200)], .5, True) for s, d, p in ((0, 2.6, .8), (.8, 2.2, .62), (0, 3.2, 1.05))] + ([mix([L(C + 'door_01', lp=3000, p=.8)], .5, True)]))
if on('kick'): snd('kick', -13, *[mix([L(C + a, g=1), L(W + b, g=.7), L(B + 'bfh1_metal_falling_01', g=.45, at=.08), sub(85, 45, .22, .6)], .12, drive=1.7) for a, b in (('metal_08', 'metal_sheet_05'), ('metal_09', 'metal_sheet_03'), ('metal_12', 'metal_slam_01'))])
if on('metal'): snd('metal', -27, *[mix([L(C + a, p=p, lp=3000)], .7, True) for a, p in (('metal_05', .8), ('metal_12', .7), ('metal_10', .6))])
# ---- hook, sacrifice, voices of the thing behind it
CH = 'chain-winch-sounds/winch - '
if on('caged'): snd('caged', -11, *[mix([L(CH + c, g=.8, d=1.8), L('fleshy-bone-breaksnap-sfx/Wet Break %d' % w, g=.9, at=.12), L('8-wet-squish-slurp-impacts/impactsplat03', g=.8, at=.16), L(W + 'metal_hit_03', g=.7, at=.1), sub(66, 32, .5, .9, .1)], .2, True, 1.6) for c, w in (('Marker #2', 2), ('Marker #5', 9))])
if on('chain'): snd('chain', -20, *[mix([L(CH + c, d=1.8)], .15) for c in ('Marker #6', 'Marker #7', 'Marker 2')])
if on('sacrifice'): snd('sacrifice', -14, mix([L('cc0-deep-monster-roar/monster_roar', d=6, g=1, p=.82), L('horror-sfx/horror_effect1', 0, 7, g=.6), L('scary-high-pitched-ghost/scaryhighpitchedghost', 1.2, 6, g=.35, p=.8), L('horror-hit-soundpack-1/Bassy 5', g=.8), sub(48, 24, 3, .8)], .35, True, tail=8.5))
if on('end'): snd('end', -16, mix([L('horror-hit-soundpack-1/Bassy 6', g=1), L('horror-hit-soundpack-1/Mid 7', g=.7, at=.05), L('horror-sfx/horror_effect2', 0, 8, g=.6, fo=3), sub(44, 26, 3, .8)], .4, True, tail=9))
if on('spotted'): snd('spotted', -13, *[mix([L('horror-hit-soundpack-1/' + a, g=1), L('horror-hit-soundpack-1/' + b, g=.7), L('jumpscare-sound/jumpscare', d=1.6, g=.5), sub(55, 28, 1.2, .9)], .3, True, 1.8, 4.5) for a, b in (('High 6', 'Bassy 5'), ('Mid 5', 'Very Bassy 3'), ('High 9', 'Mid 7'))])
if on('fadeon'): snd('fadeon', -19, *[mix([L('horror-hit-soundpack-1/' + a, d=2.2, g=1, rev=True, fi=.6, fo=.05), L('ghost-breath/ghostbreath', g=.8, at=.9, p=p), sub(60, 30, .6, .7, 2.1)], .35, True, tail=4) for a, p in (('High 6', .8), ('Mid 5', .7))])
if on('fadeoff'): snd('fadeoff', -19, *[mix([L('ghost-breath/ghostbreath', p=p, g=1), L('air-whoosh/whoosh2_0', 0, 2.5, g=.5, lp=1800), sub(60, 30, .7, .6)], .35, True, tail=3.4) for p in (.75, .9)])
VM = 'voices-of-madness/'
if on('whisper'): snd('whisper', -23, *[mix([L(VM + f, s, d, g=1, hp=350), L(VM + f2, s2, d, g=.6, at=.12, p=.88, hp=300), L('ghost-breath/ghostbreath', g=.35, p=.8, at=.1)], .55, True, tail=d + 1.6) for f, s, d, f2, s2 in (('a3-menacing', 1.3, 1.9, 'b1-menacing', 4.3), ('b1-menacing', 5.4, 2.0, 'a5-menacing', 9.0), ('a5-menacing', 7.6, 2.1, 'a3-menacing', 2.4), ('b1-menacing', 8.4, 1.8, 'a3-menacing', 3.5))])
if on('chant'): snd('chant', -27, *[mix([L('creepy-incoherent-chanting/chant%d' % i, p=.82, lp=3000)], .9, True, tail=7) for i in (3, 7, 12)])
G = '16-monster-growls/monster.'
if on('roar'): snd('roar', -13, *[mix([L(G + a, g=1, p=.8), L('monster-snarls/' + b, g=.7, p=.8), sub(70, 40, .7, .5)], .25, True, 1.7, 3.2) for a, b in (('8', 'monster-snarl-attack'), ('9', 'monster-snarl-5'), ('11', 'monster-snarls-2_0'))])
if on('grunt'): snd('grunt', -18, *[mix([L(G + a, g=1, p=p)], .08, tail=1.3) for a, p in (('1', .85), ('2', .9), ('3', .88), ('12', .85), ('5', .92))])
if on('laugh'): snd('laugh', -15, mix([L('evil-cackle-laugh-2/evil_cackle_laugh_2', g=1)], .3, True, tail=4), mix([L('evil-cackle-laugh-1/evil_cackle_laugh_1', 2.9, 2.2)], .3, True, tail=3.6))
if on('screech'): snd('screech', -14, *[mix([L('evil-screech-1/evil_screech_1', s, 1.9, g=1), L('monster-snarls/monster-snarl-attack', g=.4)], .3, True, 1.6, 3.2) for s in (.4, 1.9, 3.85)])
# ---- the survivors' voices
F1 = 'female-hurt-grunts-groans/female_hurt_grunts_groans_1'; FS = 'female-high-pitched-scream-sfx/screams_0'; MG = 'grunts-male-death-and-pain/death pain grunts'; MH = 'man-hurt-sounds/ManHurt'; PS = 'pain-sounds-by-emopreben/Painsounds v2 - Track '
if on('scream_f'): snd('scream_f', -13, *[mix([L(f, s, d, p=p, fo=.25)], .1, tail=2.6) for f, s, d, p in (('female-scream-1/female_scream_1', 0, 1.8, 1), (FS, 0, 1.5, .84), (FS, 1.6, 2.4, .8), ('female-scream-1/female_scream_1', 0, 1.8, .92))])
if on('hurt_f'): snd('hurt_f', -17, *[mix([L(F1, s, d)], .08, tail=2) for s, d in ((.42, 1.3), (2.08, 1.3), (3.7, 1.0), (4.93, 1.6), (7.3, 1.6), (9.35, 1.6))])
if on('scream_m'): snd('scream_m', -13, *[mix([L(f, s, d, p=p, fo=.25)], .1, drive=1.5, tail=2.6) for f, s, d, p in ((MG, 14.4, 2.2, 1), (MG, 23.8, 2.2, 1), (MG, 10.1, 2.0, 1.05), (MH, 3.55, 1.3, 1))])
if on('hurt_m'): snd('hurt_m', -17, *[mix([L(f, s, d, p=p)], .08, tail=1.8) for f, s, d, p in ((MG, .48, 1.6, 1), (MG, 3.94, 1.6, 1), (MG, 6.92, 1.2, 1), (MG, 8.34, 1.4, 1), (MH, .2, .75, 1), (MH, 2.15, 1.2, 1))])
if on('gasp'): snd('gasp', -26, *[mix([L('breathing-tired/breathing tired', s, 1.5, hp=200)], 0) for s in (0, 1.5, 3)])
# ---- machines and gates
if on('genfail'): snd('genfail', -10, *[mix([L(C + 'explosion', g=1), L(W + a, g=.8), L('electricity-sound-effects-0/continuousspark', g=.7, at=.05), L('electricity-sound-effects-0/spark', g=.6, at=.22), L(B + 'bfh1_metal_falling_01', g=.5, at=.15), L(K + 'impactwood15', d=.8, g=.4, lp=900), sub(66, 30, .7, 1)], .3, True, 2.2, 3) for a in ('metal_slam_01', 'metal_sheet_03')])
if on('gen'): snd('gen', -14, mix([L(W + 'metal_slam_01', g=.9), L('engine-sounds2/engine_sound', 1, 4.5, g=.9, fi=.5, fo=2, p=1.25), L(C + 'machine_01', g=.6, at=.1), L('ui-sound-effects-button-clicks-user-feedback-notifications/ding_deep', g=.35, at=.35, lp=3000), sub(60, 40, 1, .8)], .3, True, tail=6))
if on('powered'): snd('powered', -14, mix([L(C + 'metal_12', g=.8, p=.6), L('horror-hit-soundpack-1/Bassy 5', g=.9, p=.9), L('old-elevator-door/old_elevator_door', g=.6, p=.7, at=.2), L('cc0-deep-monster-roar/monster_roar', 0, 5, g=.35, p=.6, at=.4), L('electricity-sound-effects-0/continuousspark', g=.5, at=.05), sub(52, 30, 2.2, .9)], .45, True, tail=8))
if on('gateopen'): snd('gateopen', -15, mix([L('old-elevator-door/old_elevator_door', g=1, p=.8), L(WS + 'dragging metal', .5, 3.2, g=.7, at=.3, lp=3500), L('stone-door/stone_door', g=.8, at=.2, p=.7), L(W + 'metal_slam_01', g=1, at=3.5), sub(55, 30, .6, 1, 3.5)], .35, True, tail=6))
if on('escaped'): snd('escaped', -20, mix([L('horror-hit-soundpack-1/Mid 6', g=.7, lp=2500), L('ui-sound-effects-button-clicks-user-feedback-notifications/ding_deep', g=.6, at=.1, lp=3500), L('ghostly-humming/ghostly_humming', .5, 4, g=.5, fi=.4, fo=1.5)], .6, True, tail=6))
if on('lightsout'): snd('lightsout', -14, mix([L(C + 'switch_02', g=1, p=.6), L(W + 'metal_slam_01', g=.8, at=.02), L('electricity-sound-effects-0/spark', g=.6, at=.05), L('horror-hit-soundpack-1/Bassy 6', g=.8, at=.05), sub(58, 28, 1.4, .9)], .4, True, tail=5))
if on('lightson'): snd('lightson', -19, mix([L(C + 'switch_02', g=1, p=.7), L('electricity-sound-effects-0/continuousspark', g=.4, at=.06), L('100-cc0-sfx/machine_03', g=.7, at=.1)], .3, True))
if on('zap'): snd('zap', -16, *[mix([L('electricity-sound-effects-0/continuousspark', g=1), L('electricity-sound-effects-0/continuousspark', g=.8, at=.12, p=p), L('electricity-sound-effects-0/spark', g=.8, at=.2), L('electricity-sound-effects-0/continuousspark', g=.5, at=.3, p=.8)], .1) for p in (1.1, .9)])
if on('shotgun'): snd('shotgun', -7, *[mix([L('gunshot-sounds/shotty', g=1, p=p), L('gunshot-sounds/cz', d=2.5, g=.35, p=.7), L(C + 'explosion', g=.4), sub(70, 28, .6, 1)], .4, True, 2.6, 3.2) for p in (.92, .85)])
if on('rack'): snd('rack', -19, mix([L('shotgun-reload-sound-effects/Rack', g=1, lp=9000), L(W + 'metal_close_01', g=.3)], .06))
if on('chainsaw'): snd('chainsaw', -19, mix([L(WS + 'scrapes', .1, 3.4, g=1), L(WS + 'scrape5', g=.6, at=.4), L(WS + 'scrape4', g=.6, at=1.6)], .12))
# ---- small things
if on('throw'): snd('throw', -21, *[mix([L('air-woosh-move/air_move', p=p, fi=.02), L('fabric-rustling/rustling', 1.9, .3, g=.5, hp=300)]) for p in (1.9, 2.2)])
if on('heal'): snd('heal', -22, *[mix([L('fabric-rustling/rustling', s, 1.1, g=1, hp=250), L(C + 'paper_04', g=.4, at=.4, p=.7)], .05) for s in (5.2, 10.4)])
if on('pickup'): snd('pickup', -18, *[mix([L('fabric-rustling/rustling', s, .9, g=1, hp=120), L('12-wet-towel-hittingfallingpunching-floor-sounds/wet_towel_on_floor-08', g=.6, at=.25, p=.8), sub(70, 45, .2, .5, .25)], .06) for s in (.7, 2.3)])
if on('lantern'): snd('lantern', -20, mix([L('fire-crackling/fire-1', g=1, p=1.3, d=1.2), L('compressed-gas-leak-sfx/Compressed Gas Leak', d=.5, g=.4, lp=4000), L(C + 'switch_01', g=.6)], .15))
if on('snuff'): snd('snuff', -23, mix([L('compressed-gas-leak-sfx/Compressed Gas Leak', d=.8, g=1, lp=6000, fo=.6)], .1))
if on('thwip'): snd('thwip', -21, mix([L('air-woosh-move/air_move', p=2.6, fi=.005), L(C + 'spring_04', g=.4, p=1.5)]))
if on('card'): snd('card', -24, mix([L(C + 'paper_02', g=1), L(C + 'paper_04', g=.6, at=.1)]))
if on('caw'): snd('caw', -18, mix([L('crow-caw/crow_caw')], .2, True, tail=3), mix([L('crow/crow_0'), L('crow/crow_0', at=.75, p=.94, g=.8)], .2, True, tail=3))
if on('flap'): snd('flap', -24, mix([L('large-wings-flap/wings_flap_large', 0, .8, p=1.8, hp=150), L('large-wings-flap/wings_flap_large', 1.05, .8, p=1.9, at=.28, hp=150), L('large-wings-flap/wings_flap_large', 0, .8, p=2, at=.52, hp=150)]))
if on('spray'): snd('spray', -21, mix([L('compressed-gas-leak-sfx/Compressed Gas Leak', d=1, g=1, hp=1500)]))
# ---- footsteps by ground
z = 'fantozzis-footsteps-grasssand-stone/Fantozzi-'
if on('step_grass'): snd('step_grass', -27, *[mix([L(z + 'Sand%s%d' % (a, i), g=1, lp=4500), L('20-rustles-dry-leaves/' + r, g=.35, d=.25, at=.01), sub(90, 55, .09, .35)]) for (a, i), r in zip((('L', 1), ('R', 1), ('L', 2), ('R', 2), ('L', 3), ('R', 3)), [k.split('/')[1] for k in FILES if k.startswith('20-rustles')][:6])])
if on('step_stone'): snd('step_stone', -27, *[mix([L(z + 'Stone%s%d' % (a, i), g=1, lp=6000), sub(95, 60, .07, .3)], .06) for a, i in (('L', 1), ('R', 1), ('L', 2), ('R', 2), ('L', 3), ('R', 3))])
if on('step_wood'): snd('step_wood', -25, *[mix([L(z + 'Stone%s%d' % (a, i), g=.5, lp=2600), L(W + w, g=.7, p=p, lp=1600), sub(110, 65, .1, .5)] + ([L(W + 'wood_squeak_02', g=.12, p=.7, at=.03)] if i == 3 else []), .1) for a, i, w, p in (('L', 1, 'wood_hit_05', .8), ('R', 1, 'wood_hammer_02', .75), ('L', 2, 'wood_hit_09', .8), ('R', 2, 'wood_hit_05', .72), ('L', 3, 'wood_hit_08', .8), ('R', 3, 'wood_hammer_02', .82))])
if on('step_snow'): snd('step_snow', -25, *[mix([L('41-snow-shoe-steps/Corsica_S-Snow_Shoes-%02d' % i, g=1, d=.55)]) for i in (1, 2, 4, 6, 8, 10)])
# ---- loops: rendered with a cross-faded seam, and 0.2 s of run-in / run-out so the MP3 padding never shows
LOOPS = {}
def loop(name, db, y, stereo=False, x=1.5):
    y = np.atleast_2d(y); n = int(x * SR); a = y[:, :-n].copy(); f = np.linspace(0, 1, n); a[:, :n] = a[:, :n] * np.sqrt(f) + y[:, -n:] * np.sqrt(1 - f)
    r = np.sqrt((a ** 2).mean()); a = a * 10 ** (db / 20) / r; a *= min(1, .95 / np.abs(a).max()); LOOPS[name] = a
def tile(k, sec, p=1, lp=None, hp=None, ss=0, x=1.0):
    s = filt(pitch(raw(k)[int(ss * SR):], p), lp, hp); s = s / np.abs(s).max(); n = int(sec * SR); o = np.zeros(n + len(s)); m = int(min(x, len(s) / SR / 3) * SR); w = np.ones(len(s)); w[:m] = np.sqrt(np.linspace(0, 1, m)); w[-m:] = np.sqrt(np.linspace(1, 0, m)); i = 0
    while i < n: o[i:i + len(s)] += s * w; i += len(s) - m
    return o[:n]
def wind(sec, seed, lo=250, hi=900):
    r = np.random.default_rng(seed); n = int(sec * SR); w = r.standard_normal(n); a = filt(w, lo * 1.6, 60); b = filt(w, hi, lo); g = np.interp(np.arange(n), np.arange(0, n + SR * 2, SR * 2), r.uniform(.15, 1, n // (SR * 2) + 2)[:len(np.arange(0, n + SR * 2, SR * 2))]); return a * .8 + b * g * .9
if on('amb_night'): loop('amb_night', -30, np.stack([wind(24, 3) / 3 + tile('crickets-ambient-noise-loopable/crickets_1', 24, .9, 5200, 1800) * .13, wind(24, 4) / 3 + tile('crickets-ambient-noise-loopable/crickets_1', 24, .86, 5200, 1800, 3) * .13]))
if on('amb_snow'): loop('amb_snow', -29, np.stack([wind(24, 8, 300, 1300), wind(24, 9, 300, 1300)]))
if on('amb_house'): loop('amb_house', -31, np.stack([tile('4-atmospheric-ghostly-loops/atmoseerie01', 26, .9, 1500), tile('4-atmospheric-ghostly-loops/atmoseerie04', 26, .8, 1500)]) + wind(26, 5, 120, 300) * .06)
if on('drone'): loop('drone', -30, np.stack([tile('4-atmospheric-ghostly-loops/atmoseerie02', 26, .75, 900), tile('4-atmospheric-ghostly-loops/atmoseerie03', 26, .7, 1100)]))
if on('gen_run'): loop('gen_run', -24, tile('generator-loop/loop_generator_1', 7, 1, 2600) + tile('engine-sounds2/engine_sound', 7, 1.4, 1500, ss=3) * .5, x=.8)
if on('gen_fix'):
    y = np.zeros(int(9 * SR)); r = np.random.default_rng(4); t = .1
    for i, (f, s, d) in enumerate([('ratchet1', .03, .3), ('ratchet1', .38, .3), ('ratchet1', .73, .3), ('clink1', 0, .6), ('ratchet2', .08, .45), ('ratchet2', .63, .45), ('metal tapping', .47, .35), ('metal tapping', .97, .35), ('ratchet1', 1.41, .3), ('ratchet1', 1.76, .3), ('ratchet1', 2.09, .3), ('tool clatter', 0, .8), ('ratchet2', 1.58, .45), ('ratchet2', 2.13, .45), ('clink3', 0, .6), ('metal tapping', 1.94, .3)]):
        l = L(WS + f, s, d, g=.6 + r.random() * .4, lp=7000); i0 = int(t * SR); l = l[:len(y) - i0]; y[i0:i0 + len(l)] += l; t += .38 + r.random() * .28
    loop('gen_fix', -24, y, x=.4)
if on('static'): loop('static', -25, tile('frequency-static-sound-effects/static2', 5, 1, 7000, 300), x=.5)
# ---- the chase: 138 bpm, low strings hammering a minor second, drums from slammed wood and metal, a cluster that climbs
if on('chase'):
    bpm = 138; q = 60 / bpm; bars = 12; N = int(bars * 4 * q * SR); X = int(1.0 * SR); rl = [np.zeros(N + X * 3) for _ in range(2)]
    def add(x, t, g, pan=0.0):
        i = int(t * SR)
        for c, k in ((0, np.sqrt((1 - pan) / 2)), (1, np.sqrt((1 + pan) / 2))): m = min(len(x), len(rl[c]) - i); rl[c][i:i + m] += x[:m] * g * k
    def bow(f, d, bite=1.0, seed=0): # a section of six players
        r = np.random.default_rng(seed); n = int(d * SR); t = np.arange(n) / SR; y = np.zeros(n)
        for v in range(6):
            fv = f * 2 ** (r.normal(0, 7) / 1200) * (1 + .004 * np.sin(2 * np.pi * (5 + r.random()) * t + r.random() * 6)); ph = np.cumsum(fv) / SR + r.random(); y += 2 * (ph % 1) - 1
        y += r.standard_normal(n) * .5 * np.exp(-t * 30) * bite; y = filt(y, 2600, 60); body = filt(y, 420, 180) * .8 + filt(y, 1100, 700) * .5; return (y * .5 + body) / 6
    env = lambda n, a, dcy: np.minimum(1, np.arange(n) / (a * SR)) * np.exp(-np.arange(n) / (dcy * SR))
    root = 55.0; mot = [0, 0, 1, 0, 0, 6, 1, 0, 0, 0, 1, 0, 3, 1, 0, -1]
    for b in range(bars):
        up = [0, 0, 0, 0, 3, 3, 1, 1, 6, 6, 5, 4][b]
        for i in range(16): f = root * 2 ** ((mot[i] + up) / 12); x = bow(f, .2, 1.3, b * 16 + i); add(x * env(len(x), .004, .085), (b * 4 + i / 4) * q, 1.0 if i % 4 == 0 else .62, -.35); x = bow(f * 2, .16, 1.2, 999 + i); add(x * env(len(x), .004, .06), (b * 4 + i / 4) * q, .34, .4)
        for i in range(4): add(mix([L(H + 'hit35', g=1, p=.7), sub(60, 34, .3, 1)]), (b * 4 + i) * q, .75 if i % 2 == 0 else .42)
        for i in (1, 3): add(mix([L(K + 'impactwood24', d=.7, g=1, p=.9), L(W + 'metal_sheet_05', g=.4)], .3), (b * 4 + i) * q, .4, .15)
        for i in (.75, 2.5, 3.25, 3.75): add(L(C + 'metal_11', p=1.1, g=1), (b * 4 + i) * q, .16, .5)
        x = sum(bow(root * 2 ** ((24 + k + up) / 12), 4 * q + .6, .2, 50 + b * 7 + k) for k in (0, 1, 6, 7)); n = len(x); add(x * np.minimum(1, np.arange(n) / (n * .7)) * np.minimum(1, (n - np.arange(n)) / (.25 * SR)), b * 4 * q, .2 + .12 * (b % 4) / 3, -.1)
        if b % 4 == 3: add(L('horror-hit-soundpack-1/High 6', d=2, rev=True, fi=.8, fo=.03), (b * 4 + 4) * q - 2, .7)
        if b % 4 == 0: add(L('horror-hit-soundpack-1/Bassy 5', d=4), b * 4 * q, .9)
    out = []
    for c in range(2):
        y = rl[c]; y = y + fftconvolve(y, IRL)[:len(y)] * .16; h = y[:N].copy(); h[:len(y) - N] += y[N:]; h /= np.abs(h).max(); out.append(np.tanh(h * 2.1) / np.tanh(2.1))
    a = np.stack(out); LOOPS['chase'] = a * 10 ** (-17 / 20) / np.sqrt((a ** 2).mean()); LOOPS['chase'] *= min(1, .95 / np.abs(LOOPS['chase']).max())
if on('heart'): h = raw('heartbeat-single-sound/heartbeat.mp3_.flac'); i = int(np.argmax(np.abs(h))); snd('heart', -16, mix([L('heartbeat-single-sound/heartbeat.mp3_.flac', max(0, i / SR - .12), .75, g=1, lp=900), sub(58, 34, .22, .8), sub(50, 30, .2, .5, .27)], drive=1.6))
if ONLY:
    from scipy.io import wavfile
    for n, t in S.items():
        for i, x in enumerate(t): wavfile.write(f'/tmp/sfx_{n}_{i}.wav', SR, (x * 32767).astype(np.int16))
    sys.exit()
def enc(x, kb):
    x = np.atleast_2d(x); r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(len(x)), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kb}k', '-f', 'mp3', '-'], input=x.T.astype('<f4').tobytes(), capture_output=True).stdout; return r
jobs = [(n, i, t, None, 80) for n, ts in S.items() for i, t in enumerate(ts)]
for n, a in LOOPS.items(): p = int(.2 * SR); jobs.append((n, 0, np.concatenate([a[:, -p:], a, a[:, :p]], 1), (.2, .2 + a.shape[1] / SR), 128 if n == 'chase' else 80 if len(a) > 1 else 64))
with ThreadPoolExecutor(4) as ex: enc_ = list(ex.map(lambda j: enc(j[2], j[4]), jobs))
hd = {}; blob = b''
for (n, i, t, lp, _), e in zip(jobs, enc_): it = [len(blob), len(e)] + ([round(lp[0], 4), round(lp[1], 5)] if lp else []); hd.setdefault(n, []).append(it); blob += e
h = json.dumps(hd, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(OUT, 'wb').write(struct.pack('<I', len(h)) + h + blob)
print(len(jobs), 'clips', len(hd), 'sounds', os.path.getsize(OUT) // 1024, 'KB'); print('packs:', ' '.join(sorted(used)))
