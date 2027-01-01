# blood on the lens: drops, streaks and runs built as a liquid's height, then lit: thin where it is red and clear, nearly black where it is deep, wet highlights
#   python3 lensblood.py            -> public/img/fx/lens1..3.webp (1, 2: you were hit; 3: what comes back at you when you hit)
import numpy as np, os
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
W, H = 1600, 900; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/img/fx'); os.makedirs(OUT, exist_ok=True)
def noise(r, n, o=4): y = np.zeros((H, W)); [y.__iadd__(zoom(r.random((int(n * H / W * 2 ** k) + 3, int(n * 2 ** k) + 3)), (H / (int(n * H / W * 2 ** k) + 2), W / (int(n * 2 ** k) + 2)), order=3)[:H, :W] * .5 ** k) for k in range(o)]; return (y - y.min()) / (y.max() - y.min())
def make(seed, n, origin, heavy, runs, film):
    r = np.random.default_rng(seed); Z = np.zeros((H, W)); ox, oy = origin[0] * W, origin[1] * H
    def drop(x, y, a, b, ang, h, tail=0): # an ellipse of liquid, ragged at the edge, its tail pointing away from where it came
        R = int(max(a, b) * (1.5 + tail)) + 3; x0, x1, y0, y1 = max(0, int(x - R)), min(W, int(x + R)), max(0, int(y - R)), min(H, int(y + R))
        if x1 <= x0 or y1 <= y0: return
        X, Y = np.meshgrid(np.arange(x0, x1) - x, np.arange(y0, y1) - y); u, v = X * np.cos(ang) + Y * np.sin(ang), -X * np.sin(ang) + Y * np.cos(ang); th = np.arctan2(v / b, u / a); ph = r.random(6) * 6.283; wob = 1 + .10 * np.sin(3 * th + ph[0]) + .07 * np.sin(5 * th + ph[1]) + .05 * np.sin(8 * th + ph[2]) + .04 * np.sin(13 * th + ph[3]); uu = np.where(u > 0, u / (1 + tail), u); vv = v * np.where(u > 0, 1 + tail * np.clip(u / a, 0, 3) * .8, 1); q = np.sqrt((uu / a) ** 2 + (vv / b) ** 2) / wob; Z[y0:y1, x0:x1] = np.maximum(Z[y0:y1, x0:x1], h * np.sqrt(np.clip(1 - q * q, 0, 1)))
    big = []
    for i in range(n):
        s = .7 * (1 - r.random()) ** (-1 / 1.25); s = min(s, 21 * heavy)
        for _ in range(30):
            e = r.random(); x, y = (r.uniform(-20, W + 20), r.uniform(-20, H + 20)); d = np.hypot((x / W - .5) * 2, (y / H - .5) * 2); near = np.exp(-np.hypot(x - ox, y - oy) / (W * .33))
            if r.random() < np.clip((d - .55) * 1.1, 0, 1) ** 1.3 * (.25 + near * 1.2) * (1 if s < 9 else np.clip((d - .8) * 2, 0, 1)): break
        else: continue
        ang = np.arctan2(y - oy, x - ox) + r.normal(0, .16); el = 1 + r.random() ** 2 * (2.4 if s < 6 else .55); drop(x, y, s * el, s, ang, .25 + s * .05, (r.random() * 1.1 if s < 6 else r.random() * .3) if s > 2.2 else 0)
        if s > 6: big.append((x, y, s)); [drop(x + np.cos(ang + r.normal(0, .5)) * s * r.uniform(1.6, 5), y + np.sin(ang + r.normal(0, .5)) * s * r.uniform(1.6, 5), q, q * .8, ang, .25 + q * .05) for q in r.uniform(.6, 2.6, int(s * .7))]
    for x, y, s in sorted(big, key=lambda b: -b[2])[:runs]: # the heavy ones run
        L, w, px, vx = r.uniform(60, 330) * (.5 + s / 22), s * r.uniform(.26, .42), x, 0
        for t in np.arange(0, L, 1.5): vx = vx * .96 + r.normal(0, .05); px += vx; k = t / L; drop(px, y + t, w * (1 - .45 * k) * (1 + .18 * np.sin(t * .09 + s)), w * (1 - .45 * k), 0, .34 + .1 * k)
        drop(px, y + L, w * 1.25, w * 1.9, 0, .95 + w * .05)
    if film: # a smear pushed across a corner
        N = noise(r, 7); X, Y = np.meshgrid(np.linspace(0, 1, W), np.linspace(0, 1, H)); d = np.hypot(X - origin[0], (Y - origin[1]) * .7); st = noise(r, 90, 2); a = np.arctan2(Y - origin[1], X - origin[0]); streak = map_coordinates(r.random(900), [((a + np.pi) / (2 * np.pi) * 899).ravel()], order=3, mode='wrap').reshape(H, W); f = np.clip((film - d) * 3.2 + (N - .5) * 2.0 + (streak - .5) * .30, 0, 1); Z = np.maximum(Z, f ** 1.5 * (.16 + .22 * st))
    Z = gaussian_filter(Z, .9) * .75 + gaussian_filter(Z, 2.6) * .25; al = np.clip((Z - .07) / .10, 0, 1); al = al * al * (3 - 2 * al); gy, gx = np.gradient(gaussian_filter(Z, 1.0)); k = 2.6; nx, ny, nz = -gx * k * 3, -gy * k * 3, np.ones_like(Z); ln = np.sqrt(nx * nx + ny * ny + nz * nz); nx, ny, nz = nx / ln, ny / ln, nz / ln
    T = np.clip(Z, 0, 1.8); c = np.stack([.215 * np.exp(-T * 1.7), .012 * np.exp(-T * 3.0), .009 * np.exp(-T * 3.0)], 2); edge = np.exp(-((Z - .12) / .05) ** 2); c *= (1 - .55 * edge)[..., None]; c *= (.55 + .6 * np.clip(-ny * .8 + nz * .6, 0, 1))[..., None]
    def spec(l, p, q): l = np.array(l) / np.linalg.norm(l); h = l + np.array([0, 0, 1]); h /= np.linalg.norm(h); return np.clip(nx * h[0] + ny * h[1] + nz * h[2], 0, 1) ** p * q
    s = spec((-.5, -.9, .55), 90, .9) + spec((.7, -.5, .5), 60, .18) + spec((.1, .9, .35), 26, .05); s *= np.clip((Z - .14) * 5, 0, 1); c += s[..., None] * np.array([.42, .46, .52]); al = al * np.clip(.62 + Z * .75, 0, .985)
    srgb = np.where(c < .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055); pm = np.dstack([np.clip(srgb, 0, 1) * al[..., None], al]); pm = np.dstack([gaussian_filter(pm[..., k], 1.5) * .7 + gaussian_filter(pm[..., k], 4) * .3 for k in range(4)]); pm[..., :3] /= np.maximum(pm[..., 3:], 1e-3); return Image.fromarray((np.clip(pm, 0, 1) * 255).astype('u1')) # (a lens this close is never in focus)
if __name__ == '__main__':
    for i, a in enumerate([(11, 1500, (-.05, .25), 1, 9, .40), (27, 1700, (1.04, .12), 1, 10, .36), (5, 750, (.5, 1.25), .42, 2, 0)], 1):
        im = make(*a); im.save(f'{OUT}/lens{i}.webp', quality=82, method=6); print(i, os.path.getsize(f'{OUT}/lens{i}.webp') // 1024, 'KB')
