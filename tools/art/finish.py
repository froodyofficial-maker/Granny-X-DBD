# the last step of the key art: film grade, glow, grain, the official logos. python3 finish.py in.png out.png thumb|banner|plain
import sys, numpy as np, subprocess, tempfile, os
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter as gf
src, out, kind = sys.argv[1:4]; t = tempfile.mktemp('.png'); subprocess.run(['convert', src, '-depth', '8', t], check=True); a = np.asarray(Image.open(t).convert('RGB'), float) / 255; h, w = a.shape[:2]; k = h / 1080
lin = a ** 2.2; hot = np.clip(lin - .42, 0, None); bloom = sum(np.stack([gf(hot[..., c], s * k) for c in range(3)], 2) * g for s, g in ((10, .5), (40, .5), (120, .6))); lin = lin + bloom * np.array([1.1, .9, .7]); a = np.clip(lin, 0, None) ** (1 / 2.2); a = a / (1 + np.clip(a - .8, 0, None) * .8)
L = a.mean(2, keepdims=True); a = a + (np.array([-.012, .0, .022]) * np.clip(1 - L * 3, 0, 1)) + np.array([.02, .006, -.014]) * np.clip(L * 1.6 - .5, 0, 1); a = np.clip(a, 0, 1); a = a * .62 + (a * a * (3 - 2 * a)) * .38; a = np.clip((a - .012) * 1.06, 0, 1)
Y, X = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]; a *= (1 - .42 * np.clip(np.hypot(X * .92, Y * .78) - .35, 0, 1) ** 1.6)[..., None]
if kind == 'thumb' or kind == 'plain': a *= (1 - .62 * np.clip((Y - .42) / .6, 0, 1) ** 1.3)[..., None]
if kind != 'plain': # the side the logos stand on goes darker
    s = np.clip(1 - (X + 1) / (.95 if kind == 'thumb' else 1.15), 0, 1); a *= (1 - .45 * s * s * (3 - 2 * s))[..., None] if kind == 'thumb' else (1 - .38 * np.exp(-((X + .36) / .42) ** 2))[..., None]
r = np.random.default_rng(1); g = gf(r.normal(0, 1, (h, w)), .7 * k + .2); a = np.clip(a + (g / g.std() * .011 * (1 - .5 * a.mean(2)))[..., None], 0, 1); I = Image.fromarray((a * 255).astype('u1')).convert('RGBA')
if kind != 'plain':
    P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/img/'); G, D = (Image.open(P + n).convert('RGBA') for n in ('granny-logo.png', 'dbd-logo.png')); G = G.crop(G.getchannel('A').getbbox()); D = D.crop(D.getchannel('A').getbbox())
    gw = int(w * (.335 if kind == 'thumb' else .222)); G = G.resize((gw, int(G.height * gw / G.width)), Image.LANCZOS); D = D.resize((gw, int(D.height * gw / D.width)), Image.LANCZOS); gap = int(G.height * .16); x = int(w * (.055 if kind == 'thumb' else .215)); y = (h - G.height - gap - D.height) // 2
    for im, yy in ((G, y), (D, y + G.height + gap)):
        sh = Image.new('RGBA', I.size, (0, 0, 0, 0)); sh.paste((0, 0, 0, 200), (x, yy), im.getchannel('A')); I.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14 * k))); q = np.asarray(im, float).copy(); q[..., :3] *= np.array([.95, .92, .85]); I.alpha_composite(Image.fromarray(q.astype('u1')), (x, yy))
I.convert('RGB').save(out, quality=95)
