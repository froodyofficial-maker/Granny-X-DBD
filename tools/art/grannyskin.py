# Granny's texture, rebuilt: a linen nightgown that has been worn for years, old wrinkled skin, and a head with ten times the pixels.
#   SKIN=<folder with granny.orig.glb, sr4.png (the original atlas enlarged 4x), rough_linen_*.jpg, brown_leather_*.jpg, fabric_leather_01_*.jpg (Poly Haven, CC0)> python3 grannyskin.py
import json, struct, io, os, sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, map_coordinates as mc, distance_transform_edt as edt, zoom
D = os.environ['SKIN'] + '/'; N = 2048; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models/granny.glb')
b = open(D + 'granny.orig.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]
CT = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}; CN = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; c = CN[a['type']]; t = np.dtype(CT[a['componentType']]); w = t.itemsize * c; st = v.get('byteStride') or w; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.stack([np.frombuffer(B, t, c, o + k * st) for k in range(a['count'])])
prim = J['meshes'][0]['primitives'][0]; at = {k: acc(a) for k, a in prim['attributes'].items() if k != 'TEXCOORD_1'}; I = acc(prim['indices']).reshape(-1, 3).astype(int); P, U = at['POSITION'], at['TEXCOORD_0']
# the head gets an island of its own, front and back
ISL = [((.392, .411, .508, .5005), (.632, .012, .992, .346)), ((.392, .9255, .508, 1.), (.632, .520, .992, .812))]
uv = U.copy(); tri = I.copy(); extra = []; cen = U[I]; top = P[I][:, :, 1].min(1) > 3.86
for (x0, y0, x1, y1), (X0, Y0, X1, Y1) in ISL:
    m = top & (cen[:, :, 0].min(1) >= x0) & (cen[:, :, 0].max(1) <= x1) & (cen[:, :, 1].min(1) >= y0) & (cen[:, :, 1].max(1) <= y1); ids = np.unique(I[m]); base = len(P) + len(extra); mp = {k: base + q for q, k in enumerate(ids)}; extra += list(ids); tri[m] = np.vectorize(mp.get)(I[m]); u = U[ids]; uv = np.vstack([uv, np.c_[X0 + (u[:, 0] - x0) / (x1 - x0) * (X1 - X0), Y0 + (u[:, 1] - y0) / (y1 - y0) * (Y1 - Y0)]]); print('head island', m.sum(), 'triangles')
at = {k: np.vstack([a, a[extra]]) if extra else a for k, a in at.items()}; at['TEXCOORD_0'] = uv.astype('<f4'); P = at['POSITION']; U0 = np.vstack([U, U[extra]])
# where every texel sits on her, and where it was in the old sheet
pos = np.full((N, N, 3), np.nan); src = np.zeros((N, N, 2)); nor = np.zeros((N, N, 3))
for t in tri:
    q = uv[t] * N; x0, y0 = np.floor(q.min(0)).astype(int) - 1; x1, y1 = np.ceil(q.max(0)).astype(int) + 1; x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, N - 1), min(y1, N - 1); X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); a, b_, c = q; d = (b_[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b_[1] - a[1])
    if abs(d) < 1e-9: continue
    u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; v = ((b_[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b_[1] - a[1])) / d; e = .0; m = (u >= -e) & (v >= -e) & (u + v <= 1 + e); yy, xx = Y[m].astype(int), X[m].astype(int); uu, vv = u[m][:, None], v[m][:, None]
    for M, S in ((pos, P), (src, U0), (nor, at['NORMAL'])): M[yy, xx] = S[t[0]] + uu * (S[t[1]] - S[t[0]]) + vv * (S[t[2]] - S[t[0]])
bad = np.isnan(pos[..., 0]); dist, ix = edt(bad, return_indices=True); pos = pos[ix[0], ix[1]]; nor = nor[ix[0], ix[1]]; gy, gx = np.mgrid[0:N, 0:N]; s0 = src[ix[0], ix[1]]; cov = dist < 24
big = np.asarray(Image.open(D + 'sr4.png').convert('RGB'), 'f4') / 255; S4 = big.shape[0]; yv, xv = s0[..., 1] * S4 - .5, s0[..., 0] * S4 - .5
old = np.stack([mc(big[..., c], [yv, xv], order=1, mode='nearest') for c in range(3)], 2); lin = np.where(old < .04045, old / 12.92, ((old + .055) / 1.055) ** 2.4); L = lin @ [.2126, .7152, .0722]
head = np.zeros((N, N), bool)
for _, (X0, Y0, X1, Y1) in ISL: head[int(Y0 * N) - 6:int(Y1 * N) + 6, int(X0 * N) - 6:int(X1 * N) + 6] = True
x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; sat = gf(old.max(2) - old.min(2), 5) / (gf(old.max(2), 5) + .03); skin = head | (np.abs(x) > 1.02) | (y > 3.93) | ((sat > .16) & (y > 3.1)); sk = gf(skin.astype('f4'), 1.5)
rg = np.random.default_rng(5); V = rg.random((48, 48, 48)).astype('f4')
def ns(f, sx=1, sy=1, sz=1, o=3): return sum(mc(V, [(x * f * sx * 2 ** k + 3.1 * k + 50), (y * f * sy * 2 ** k + 50), (z * f * sz * 2 ** k + 50)], order=1, mode='wrap') * .5 ** k for k in range(o)) / sum(.5 ** k for k in range(o))
def scan(name, sc, w=1., rot=False): # laid on by place on the body, so front and back match in size
    a = np.asarray(Image.open(D + name).convert('RGB').resize((1024, 1024), Image.LANCZOS), 'f4') / 255; h = x if not rot else y; k = y if not rot else x; return np.stack([mc(a[..., c], [(-k * sc * 1024) % 1024, (h * sc * w * 1024) % 1024], order=1, mode='wrap') for c in range(3)], 2)
hi = lambda a, s: a - gf(a, s)
# ---- the gown
ln = scan('rough_linen_d.jpg', .62); lh = scan('rough_linen_h.jpg', .62)[..., 0]; weave = ln.mean(2) / ln.mean(); det = np.clip(L / (gf(L, 26) + .02), .35, 1.5) # (creases drawn in the old sheet, without its big light and dark)
hem = np.clip((2.5 - y + (ns(3.2, 1, .22) - .5) * 3.0) / 2.1, 0, 1); dirt = np.clip(hem ** 1.3 * 1.0 + np.clip((ns(1.3, o=4) - .47) * 3.6, 0, 1) * .6 + np.clip((ns(7, 1, .07) - .52) * 4, 0, 1) * .35 + np.clip((ns(6) - .60) * 4, 0, 1) * .3, 0, 1)
base = np.array([.235, .205, .155]) * (weave ** 1.3)[..., None] * (det ** .9)[..., None] * (.72 + .5 * ns(.9))[..., None]; yel = np.clip((ns(1.9, 1, .8) - .5) * 4, 0, 1)[..., None]; base = base * (1 - yel * .55) + base * np.array([.86, .66, .40]) * yel * .55
ring = np.exp(-((ns(1.5, o=2) - .57) / .018) ** 2)[..., None]; base *= 1 - ring * .30; gown = base * (1 - dirt[..., None] * .93) + np.array([.030, .021, .013]) * (.6 + .8 * ns(14))[..., None] * dirt[..., None] * .93
# old blood: thrown up her front, run down, gone brown; wiped hands on the sides
front = np.clip(nor[..., 2] * 2.2 + .2, 0, 1); bn = ns(3.4, 1, .6, o=4); sp = ns(15, o=2); fine = ns(36, o=2); fall = np.exp(-((y - 2.55) / 1.05) ** 2) * np.exp(-((x - .1) / .7) ** 2); runs = np.clip((ns(13, 1, .05, 1, 2) - .60) * 7, 0, 1) * np.clip((3.1 - y) * 1.3, 0, 1) * np.clip((y - .9 - ns(8, 1, .01) * 1.3) * 3, 0, 1)
br = ns(11, 1, .5, o=4); soak = np.clip(((bn * .62 + br * .38) * (.35 + fall) * 1.62 - .80) * 5.5, 0, 1) * (.55 + .45 * np.clip((br - .35) * 4, 0, 1)) + np.clip(((bn * .62 + br * .38) * (.35 + fall) * 1.62 - .70) * 4, 0, 1) * .25; drops = np.clip((sp - .745 + fall * .13) * 22, 0, 1) + np.clip((fine - .76 + fall * .10) * 24, 0, 1); bl = np.clip((soak + np.clip(drops, 0, 1) * np.clip(fall * 1.6, 0, 1) + runs * np.clip(fall * 1.5 - .1, 0, 1)) * front, 0, 1); edge = np.clip(bl * (1 - bl) * 4, 0, 1); bc = np.array([.046, .0095, .0065]) * (1.1 - .55 * bl * ns(7))[..., None] * (weave ** .8)[..., None]; gown = gown * (1 - bl[..., None] * .95) + bc * bl[..., None] * .95; gown *= (1 - .25 * edge)[..., None]
fold = np.sin(np.arctan2(x, z + .001) * 9 + ns(1.1, 1, .35) * 9) * .5 + (ns(2.6, 1, .18) - .5) * 2.4; fold *= np.clip((3.3 - y) * .9, 0, 1); wr = hi(ns(5.5, .8, 1, .8, 4), 9)
H1 = gf(fold, 2) * 3.2 + wr * 7 + (gf(lh, .7) - .5) * 1.5 + gf(det, 1.5) * 2.0
# ---- the skin
lk = np.where(head, scan('brown_leather_h.jpg', 1.5)[..., 0], scan('brown_leather_h.jpg', .40, rot=True)[..., 0]); fk = scan('fabric_leather_01_d.jpg', .9).mean(2); crease = np.clip(hi(lk, 14) * 3.2 + .5, 0, 1); blot = ns(5, o=4); vein = np.exp(-((ns(4.2, o=3) - .5) / .012) ** 2) * np.clip((ns(1.7) - .42) * 5, 0, 1); spot = np.clip((ns(17, o=2) - .70) * 14, 0, 1)
col = np.clip(lin, 0, 1); g = (col @ [.3, .59, .11])[..., None]; col = g + (col - g) * .72; flesh = np.clip((g - .05) * 7, 0, 1); col = col * (np.array([.95, .97, .96]) * (.58 + .55 * crease)[..., None] * (.80 + .40 * blot)[..., None]); col *= 1 - flesh * vein[..., None] * np.array([.42, .24, .12]) * .8; col *= 1 - flesh * spot[..., None] * np.array([.35, .52, .62]) * .8; col *= (fk / fk.mean())[..., None] ** .6
grim = np.clip((ns(3.1, o=4) - .47) * 3.4, 0, 1) * (.35 + .65 * (1 - crease)); col = col * (1 - grim[..., None] * .55) + np.array([.028, .020, .014]) * grim[..., None] * .55
hand = np.clip((np.abs(x) - 1.72 + (ns(4) - .5) * .9) * 2.2, 0, 1) * np.clip(.35 + ns(9) * 1.1, 0, 1); hb = np.clip(hand * (.55 + .6 * (1 - crease)), 0, 1) * (np.abs(x) > 1.0); col = col * (1 - hb[..., None] * .86) + np.array([.088, .011, .008]) * (.6 + .7 * crease)[..., None] * hb[..., None] * .86
# the mouth ran over the chin; the eyes sit in bruised skin
if True:
    face = head & (gy < N * .36); ry = y; mouth = face & (z > 0); cx = x; chin = np.clip((ns(34, 1, .025, .2, 2) - .56 + np.exp(-((ry - 4.17) / .03) ** 2) * .12) * 9, 0, 1) * np.exp(-(cx / .085) ** 4) * np.clip((4.20 - ry) * 30, 0, 1) * np.clip((ry - 3.96) * 9, 0, 1) * mouth; col = col * (1 - chin[..., None] * .8) + np.array([.07, .008, .006]) * chin[..., None] * .8
H2 = (gf(lk, .8) - .5) * np.where(head, 9., 7.) + hi(gf(L, 1.2), 30) * np.where(head, 16., 6.) + (fk - .4) * 3 - vein * 0.5
k = sk[..., None]; out = gown * (1 - k) + col * k; H = H1 * (1 - sk) + H2 * sk
dark = np.clip(1 - dist / 60, 0, 1)[..., None]; out = np.clip(out, .002, .62); gyy, gxx = np.gradient(H); st = np.where(head, .55, .62); nx, ny = -gxx * st, -gyy * st; m = np.sqrt(nx ** 2 + ny ** 2 + 1); NM = np.dstack([nx / m, ny / m, 1 / m]) * .5 + .5; NM[~cov] = [.5, .5, 1]
rough = np.clip((.94 - .22 * bl) * (1 - sk) + (.62 - .16 * crease + .1 * grim - .22 * hb - (.25 * chin)) * sk, .2, 1); R = np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)])
srgb = np.where(out < .0031308, out * 12.92, 1.055 * out ** (1 / 2.4) - .055); srgb[~cov] = [.1, .08, .07]
def jpg(a, q, s=N): bb = io.BytesIO(); Image.fromarray((a.clip(0, 1) * 255).astype('u1')).resize((s, s), Image.LANCZOS).save(bb, 'JPEG', quality=q, subsampling=0 if q > 88 else 2); return bb.getvalue()
new = {0: jpg(srgb, 84), 1: jpg(NM, 82)}; Image.fromarray((srgb.clip(0, 1) * 255).astype('u1')).save(D + 'new.png'); Image.fromarray((NM * 255).astype('u1')).save(D + 'newn.png'); Image.fromarray((rough * 255).astype('u1')).save(D + 'newr.png')
# ---- write it back: the changed pictures and the changed mesh go at the end of a fresh buffer
views, blob = [], b''
def put(raw, **kw):
    global blob; blob += b'\0' * (-len(blob) % 4); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(raw), **kw)); blob += raw; return len(views) - 1
imv = {im['bufferView']: i for i, im in enumerate(J['images'])}; accs = J['accessors']; dead = {prim['indices'], *prim['attributes'].values()}; remap = {}
use = {a['bufferView'] for i, a in enumerate(accs) if i not in dead and 'bufferView' in a} | set(imv)
for i, v in enumerate(J['bufferViews']):
    if i not in use: continue
    raw = new.get(imv[i]) if i in imv and imv[i] in new else B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]; remap[i] = put(raw, **{k: v[k] for k in ('byteStride', 'target') if k in v})
for i, a in enumerate(accs):
    if i not in dead and 'bufferView' in a: a['bufferView'] = remap[a['bufferView']]
for im in J['images']: im['bufferView'] = remap[im['bufferView']]
def add(a, typ, tgt): v = put(a.tobytes(), target=tgt); d = dict(bufferView=v, componentType={'<f4': 5126, '<u2': 5123, '|u1': 5121, '<u4': 5125}[a.dtype.str], count=len(a), type=typ); (typ == 'VEC3') and d.update(min=a.min(0).tolist(), max=a.max(0).tolist()); accs.append(d); return len(accs) - 1
for k2, a in at.items(): prim['attributes'][k2] = add(np.ascontiguousarray(a), {2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[a.shape[1]], 34962)
prim['attributes'].pop('TEXCOORD_1', None); prim['indices'] = add(tri.reshape(-1, 1).astype('<u2'), 'SCALAR', 34963)
for i in dead: accs[i] = dict(accs[prim['indices']]) if i < 0 else {'bufferView': accs[-1]['bufferView'], 'componentType': 5123, 'count': 3, 'type': 'SCALAR'}
mr = put(jpg(R, 80, 1024)); J['images'].append({'bufferView': mr, 'mimeType': 'image/jpeg'}); J['textures'].append({'sampler': 0, 'source': len(J['images']) - 1}); M = J['materials'][0]; M['pbrMetallicRoughness'].update(metallicRoughnessTexture={'index': len(J['textures']) - 1}, roughnessFactor=1.0)
J['bufferViews'] = views; J['buffers'] = [{'byteLength': len(blob)}]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob += b'\0' * (-len(blob) % 4); open(OUT, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob); print('granny.glb', (28 + len(js) + len(blob)) // 1000, 'KB')
