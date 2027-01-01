# the menu's own materials: a wall of her house (plaster, torn wallpaper, damp) lit from the side, a torn paper edge, scratches, smears, worn ink.
#   PH=<Poly Haven folder with t/worn_plaster_wall, t/decrepit_wallpaper> python3 menuparts.py   -> public/img/ui/*.webp
import numpy as np, os
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, zoom, map_coordinates as mc
PH = os.environ['PH'] + '/t/'; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/img/ui/'); os.makedirs(OUT, exist_ok=True); R = np.random.default_rng(21)
def noise(h, w, n, o=5, s=None, sx=1., sy=1.):
    q = R if s is None else np.random.default_rng(s); y = np.zeros((h, w))
    for k in range(o): a = q.random((int(n * sy * h / w * 2 ** k) + 4, int(n * sx * 2 ** k) + 4)); y += zoom(a, (h / (a.shape[0] - 1), w / (a.shape[1] - 1)), order=3)[:h, :w] * .55 ** k
    return (y - y.min()) / (y.max() - y.min())
img = lambda t, f, s: np.asarray(Image.open(PH + t + '/' + f).convert('RGB').resize((s, s), Image.LANCZOS), float) / 255
# ---- the wall
S = 1280; pl, pn = img('worn_plaster_wall', 'diff.jpg', S) ** 2.2, img('worn_plaster_wall', 'nor.jpg', S) * 2 - 1; wp, wn = img('decrepit_wallpaper', 'diff.jpg', S) ** 2.2, img('decrepit_wallpaper', 'nor.jpg', S) * 2 - 1; Y, X = np.mgrid[0:S, 0:S].astype(float)
# an old damask, printed: one motif, mirrored, in a half-drop repeat
def motif(u, v): # u, v in -1..1
    a = np.abs(u); r = np.hypot(a, v); t = np.arctan2(v, a); leaf = np.hypot(a * 1.5, v * .8) - .62 - .16 * np.cos(t * 6); core = np.hypot(a * 2.3, v * 1.15 + .05) - .33 - .08 * np.cos(t * 4 + 1); stem = np.abs(a - .10 - .30 * np.sin((v + 1) * 2.2) ** 2) - .035; curl = np.abs(np.hypot(a - .55, v - .55) - .2) - .05; curl2 = np.abs(np.hypot(a - .5, v + .62) - .15) - .045; k = np.maximum.reduce([-leaf * (core > .07), -core, -curl * 1.2, -curl2 * 1.2, -stem * (r > .6)]); return np.clip(k * 30 + .5, 0, 1)
P = 160; ux = X / P; col = np.floor(ux); uy = Y / (P * 1.5) + (col % 2) * .5; D = motif((ux - col) * 2 - 1, (uy - np.floor(uy)) * 2 - 1); D = gf(D, .8) * (.55 + .45 * noise(S, S, 40))
paper = wp / wp.mean((0, 1)) * np.array([.066, .078, .064]); paper = paper * (1 - D[..., None] * .46) * (.55 + .9 * noise(S, S, 3)[..., None]); g = pl.mean(2, keepdims=True); plaster = (g + (pl - g) * .6) * .62
tear = noise(S, S, 3.2, 7, 4) * .8 + noise(S, S, 9, 5, 8, 1, .35) * .2; th = np.quantile(tear, .70); d = tear - th; off = np.clip(d * 90, 0, 1); lip = np.exp(-((d + .006) / .008) ** 2); shade = np.exp(-((d - .012) / .016) ** 2)
C = paper * (1 - off[..., None]) + plaster * off[..., None] * (1 - .55 * shade[..., None]); C = C * (1 - lip[..., None] * .8) + np.array([.20, .18, .14]) * lip[..., None] * .8 * (.5 + .7 * noise(S, S, 60)[..., None])
H = gf(np.clip(-d * 90, 0, 1), 1.1) * 2.6 + D * .25; gy, gx = np.gradient(H); N = wn * (1 - off[..., None]) + pn * off[..., None]; nx, ny = N[..., 0] * 1.5 - gx * 1.8, N[..., 1] * 1.5 + gy * 1.8; nz = np.ones_like(nx); l = np.sqrt(nx ** 2 + ny ** 2 + 1); lit = np.clip((nx * -.62 + ny * .48 + nz * .62) / l, 0, 1) ** 1.2 * 1.55
damp = np.clip((noise(S, S, 2, 6, 31, 1, .5) - .48) * 3.2, 0, 1); drip = np.clip((noise(S, S, 26, 3, 33, 1, .03) - .62) * 5, 0, 1) * np.clip((noise(S, S, 2, 2, 34) - .4) * 3, 0, 1); C = C * lit[..., None] * (1 - damp[..., None] * .62) * (1 - drip[..., None] * .45) * np.array([1.04, .98, .88]); C *= 1.9
Image.fromarray((np.clip(C, 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(OUT + 'wall.webp', quality=72, method=6)
A = lambda a, n, q=70: Image.fromarray(np.dstack([np.full(a.shape, 255, 'u1')] * 3 + [(np.clip(a, 0, 1) * 255).astype('u1')]), 'RGBA').save(OUT + n + '.webp', quality=q, method=6, alpha_quality=80)
# ---- torn edge: solid on the left, ripped on the right (stretched to the height of the screen)
h, w = 1400, 150; e = 62 + (noise(h, h, 5, 6, 51)[:, 0] - .5) * 90 + (noise(h, h, 40, 4, 52)[:, 9] - .5) * 16; x = np.arange(w)[None]; A(np.clip((e[:, None] - x) / 1.6 + (noise(h, w, 30, 3, 53) - .5) * 2, 0, 1), 'tear')
# ---- a smear: dragged left to right, dry bristles, running out
h, w = 150, 1100; st = noise(h, w, 3, 5, 61, 1, 60); st2 = noise(h, w, 2, 3, 62, 1, 160); y = np.linspace(-1, 1, h)[:, None]; u = np.linspace(0, 1, w)[None]; env = np.clip((1 - np.abs(y + (noise(h, w, 4, 3, 63, 1, .01) - .5) * .5) ** 2.6) * 1.6, 0, 1); dry = .18 + .95 * u; A(np.clip((st * .55 + st2 * .6 - dry * .62 + .16) * 4.2, 0, 1) * env * np.clip(u * 40, 0, 1) * np.clip((1 - u) * 5, 0, 1) * (.72 + .28 * noise(h, w, 50)), 'smear')
# ---- a scratch: a nail pulled along the wall, twice
h, w = 16, 1000; u = np.linspace(0, 1, w)[None]; y = np.arange(h)[:, None]; a = np.zeros((h, w))
for s, c, th_, lo, hi in ((71, 7, 1.0, 0, 1), (72, 9.6, .55, .12, .71), (73, 5.2, .4, .4, .94)): q = c + (noise(8, w, 4, 4, s)[3] - .5) * 3.2; p = (.35 + .9 * noise(8, w, 24, 4, s + 9)[3]) * th_; k = np.clip(p - np.abs(y - q) * .8 + .25, 0, 1) * np.clip((u - lo) * 60, 0, 1) * np.clip((hi - u) * 14, 0, 1); a = np.maximum(a, k * (noise(8, w, 60, 2, s + 5)[2] > .26))
A(a, 'scratch', 80)
# ---- worn ink: what is missing from old lettering (tile)
s = 420; n1, n2 = noise(s, s, 20, 5, 81), noise(s, s, 90, 2, 82); v = 1 - np.clip((n1 * .62 + n2 * .38 - .565) * 9, 0, 1) * .82; sc = np.zeros((s, s)); [sc.__iadd__(np.exp(-((np.cos(a) * (np.mgrid[0:s, 0:s][0] - b) + np.sin(a) * (np.mgrid[0:s, 0:s][1] - c)) / .8) ** 2) * (noise(s, s, 6, 2, 90 + i) > .55)) for i, (a, b, c) in enumerate(zip(R.uniform(-.5, .5, 9), R.uniform(0, s, 9), R.uniform(0, s, 9)))]; A(v * (1 - np.clip(sc, 0, 1) * .7), 'wear', 80)
# ---- a blot: behind the power and the item
s = 260; yy, xx = np.mgrid[-1:1:s * 1j, -1:1:s * 1j]; r = np.hypot(xx, yy); t = np.arctan2(yy, xx); f = noise(s, s, 5, 6, 95); A(np.clip((.80 + (f - .5) * .42 - r) * 7, 0, 1) * (.86 + .14 * noise(s, s, 30)), 'blot')
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(OUT + f) // 1024, 'KB')
