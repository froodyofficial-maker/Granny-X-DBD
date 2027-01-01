# blood on floors: one sheet of four (splatter | pool / cast-off, flying towards the bottom | drag smear, left to right), as liquid heights, lit like lensblood.py
#   python3 floorblood.py   -> rewrites WET and WETN in public/js/bloodimg.js
import numpy as np, os, io, re, base64
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
C = 1024; r = np.random.default_rng(12); Y, X = np.mgrid[0:C, 0:C].astype(float)
def noise(n, o=4, seed=None): q = r if seed is None else np.random.default_rng(seed); y = np.zeros((C, C)); [y.__iadd__(zoom(q.random((n * 2 ** k + 3,) * 2), C / (n * 2 ** k + 2), order=3)[:C, :C] * .5 ** k) for k in range(o)]; return (y - y.min()) / (y.max() - y.min())
def drop(Z, x, y, a, b, ang, h, tail=0.):
    R = int(max(a, b) * (1.5 + tail)) + 3; x0, x1, y0, y1 = max(0, int(x - R)), min(C, int(x + R)), max(0, int(y - R)), min(C, int(y + R))
    if x1 <= x0 or y1 <= y0: return
    u0, v0 = X[y0:y1, x0:x1] - x, Y[y0:y1, x0:x1] - y; u, v = u0 * np.cos(ang) + v0 * np.sin(ang), -u0 * np.sin(ang) + v0 * np.cos(ang); th = np.arctan2(v / b, u / a); p = r.random(4) * 6.28; w = 1 + .11 * np.sin(3 * th + p[0]) + .08 * np.sin(5 * th + p[1]) + .05 * np.sin(9 * th + p[2]) + .03 * np.sin(14 * th + p[3]); uu = np.where(u > 0, u / (1 + tail), u); vv = v * np.where(u > 0, 1 + tail * np.clip(u / a, 0, 3) * .8, 1); q = np.hypot(uu / a, vv / b) / w; Z[y0:y1, x0:x1] = np.maximum(Z[y0:y1, x0:x1], h * np.sqrt(np.clip(1 - q * q, 0, 1)))
def blob(cx, cy, R, seed, rag=.5, squash=1.): # a puddle finding its level: a warped distance, flat on top, rounded at the rim
    n1, n2, n3 = noise(3, 4, seed), noise(3, 4, seed + 1), noise(7, 4, seed + 2); dx, dy = (X - cx) + (n1 - .5) * R * 1.3 * rag, (Y - cy) / squash + (n2 - .5) * R * 1.3 * rag; return np.hypot(dx, dy) / R + (n3 - .5) * .5 * rag
def splatter():
    Z = np.zeros((C, C)); d = blob(500, 520, 120, 3, 1.0); Z = np.maximum(Z, np.clip((1 - d) * 3, 0, 1) ** .6 * .85)
    for _ in range(950):
        s = min(1.1 * (1 - r.random()) ** (-1 / 1.35), 34); a = r.random() * 6.283 + .5 * np.sin(r.random() * 6.28); q = abs(r.normal(0, 175)) * (1 if s < 9 else .62) + 20; lob = 1 + .55 * np.cos(a * 2 - 1.1) * .6 + .3 * np.cos(a * 3 + 2); x, y = 500 + np.cos(a) * q * lob, 520 + np.sin(a) * q * lob; el = 1 + min(1.8, q / 420) * r.random(); drop(Z, x, y, s * el, s, a, .28 + min(s, 14) * .045, r.random() * .8 if s < 7 else .1)
    return Z
def pool():
    d = blob(512, 512, 330, 31, .62, .86); Z = np.clip((1.02 - d) * 2.1, 0, 1); Z = np.sqrt(1 - (1 - Z) ** 2) * (1.0 + .35 * np.clip(1 - d, 0, 1)) # (rises fast at the rim, then level)
    for a in range(6): dd = blob(512 + r.normal(0, 260), 512 + r.normal(0, 230), r.uniform(30, 85), 60 + a * 5, .8); z = np.clip((1 - dd) * 2.6, 0, 1); Z = np.maximum(Z, np.sqrt(1 - (1 - z) ** 2) * .7)
    for _ in range(150): s = min(1.3 * (1 - r.random()) ** (-1 / 1.5), 16); a = r.random() * 6.28; q = r.uniform(300, 490); drop(Z, 512 + np.cos(a) * q, 512 + np.sin(a) * q * .9, s, s * .9, a, .3 + s * .04)
    return Z
def cast():
    Z = np.zeros((C, C)) # thrown off a swing: long lines of drops, the further the longer and finer
    for _ in range(1500):
        s = min(.95 * (1 - r.random()) ** (-1 / 1.5), 22); t = r.beta(1.3, 1.7); a = r.normal(0, .24) + .30 * np.sin(r.integers(0, 5) * 1.9); q = 60 + t * 900; x, y = 512 + np.sin(a) * q, 20 + np.cos(a) * q; s *= 1.15 - .6 * t; el = 1.2 + 3.4 * t * r.uniform(.5, 1.1); drop(Z, x, y, s * el, s, np.pi / 2 - a, .26 + min(s, 12) * .05, .9 * r.random())
    return Z
def smear():
    st = gaussian_filter(r.random((C, C)), (1.6, 150), mode='wrap'); st = (st - st.min()) / (st.max() - st.min()); st2 = gaussian_filter(r.random((C, C)), (5, 220)); st2 = (st2 - st2.min()) / (st2.max() - st2.min()); n = noise(6, 4, 9); mid = 512 + 40 * np.sin(X / 190) + (noise(4, 2, 77) - .5) * 70; w = 150 * (1 - .35 * X / C) * (.8 + .5 * n); across = np.clip(1 - np.abs(Y - mid) / w, 0, 1) ** .5; along = np.clip(X / 90, 0, 1) * np.clip((C - 30 - X) / 620, 0, 1) ** .8; k = across * along; Z = np.clip((k * 1.5 + st * .9 + st2 * .7 - 1.45) * 1.6, 0, 1) * (.20 + .28 * st); h = blob(150, 512, 95, 41, .9); Z = np.maximum(Z, np.clip((1 - h) * 2.2, 0, 1) ** .7 * .8)
    for _ in range(160): s = min(1.1 * (1 - r.random()) ** (-1 / 1.6), 9); drop(Z, r.uniform(60, 980), 512 + r.normal(0, 170), s * 1.4, s, 0, .28 + s * .04)
    return Z
Z = np.block([[splatter(), pool()], [cast(), smear()]]); m = np.ones_like(Z); e = 10
for a in (0, 1): i = np.arange(2 * C) % C; f = np.clip(np.minimum(i, C - 1 - i) / e, 0, 1); m *= f[:, None] if a == 0 else f[None]
Z = gaussian_filter(Z, .9) * m; al = np.clip((Z - .05) / .09, 0, 1); al = al * al * (3 - 2 * al); T = np.clip(Z, 0, 1.6); col = np.stack([.175 * np.exp(-T * 1.55), .0085 * np.exp(-T * 2.4), .0062 * np.exp(-T * 2.4)], 2); rim = np.exp(-((Z - .10) / .05) ** 2); col *= (1 - .5 * rim)[..., None]; al *= np.clip(.66 + Z * .55, 0, .985)
# under the clear parts keep the colour going, or the edges go black when the picture is scaled down
base = np.array([.10, .005, .004]); k = al[..., None]; col = col * np.clip(k * 3, 0, 1) + base * (1 - np.clip(k * 3, 0, 1)); srgb = np.where(col < .0031308, col * 12.92, 1.055 * col ** (1 / 2.4) - .055); W = Image.fromarray((np.dstack([srgb, al]) * 255).astype('u1'))
H = gaussian_filter(np.minimum(Z, 1.1), 1.3); gy, gx = np.gradient(H); s = 5.5; nx, ny = -gx * s, gy * s; ln = np.sqrt(nx * nx + ny * ny + 1); NM = Image.fromarray(((np.dstack([nx / ln, ny / ln, 1 / ln]) * .5 + .5) * 255).astype('u1')).resize((C, C), Image.LANCZOS)
def b64(i, q): b = io.BytesIO(); i.save(b, 'WEBP', quality=q, method=6, exact=True); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/js/bloodimg.js'); t = open(p).read(); w, n = b64(W, 80), b64(NM, 74); t = re.sub(r"export const WET = '[^']*'", lambda _: "export const WET = '" + w + "'", t); t = re.sub(r"export const WETN = '[^']*'", lambda _: "export const WETN = '" + n + "'", t); t = re.sub(r'^// 1\.9\.0: the blood atlases[^\n]*', '// the blood sheets (textures.js): WET / WETN by tools/art/floorblood.py (2.0.1), SNOW by tools/test/bakeblood-page.js. 2x2 cells: splatter, pool, cast-off, smear', t); open(p, 'w').write(t); print(len(w) // 1365, len(n) // 1365, 'KB'); bg = Image.new('RGBA', W.size, (96, 92, 86, 255)); bg.alpha_composite(W); bg.convert('RGB').resize((1000, 1000)).save('/tmp/floorblood.jpg')
